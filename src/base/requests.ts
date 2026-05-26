import { Application, Request, Response } from "express";
import multer from "multer";
import ffmpeg from "fluent-ffmpeg";
import ffmpegStatic from "ffmpeg-static";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { sendMessageToAssistant, transcribeAudio } from "./gpt";
import transformData from "./transformJSON";
import { getStreets } from "./landmarks";
import updateLandMarkSheet from "./updateLandMarkSheet";
import Logs from "./sql";
import DOMRia from "./parsers/domria";
import OLX from "./parsers/olx";
import writeNeccessaryData from "./parsers/writeNeccessaryData";

dotenv.config();

if (ffmpegStatic) {
    ffmpeg.setFfmpegPath(ffmpegStatic);
} else {
    console.error("Ошибка: ffmpeg-static не найден!");
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const uploadPath = path.join(__dirname, "uploads");
        if (!fs.existsSync(uploadPath)) {
            fs.mkdirSync(uploadPath, { recursive: true });
        }
        cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
        cb(null, `${Date.now()}-${file.originalname}`);
    }
});

const upload = multer({ storage });

const convertToOgg = (inputPath: string, outputPath: string): Promise<string> => {
    return new Promise((resolve, reject) => {
        ffmpeg(inputPath)
            .toFormat("ogg")
            .on("end", () => resolve(outputPath))
            .on("error", (err: any) => reject(err))
            .save(outputPath);
    });
};


export default async function Requests(app: Application, redis: any) {
    app.post("/send_voice", upload.single("audio"), async (req: Request, res: Response) => {
        const logs = Logs();
    
        try {
            if (!req.file) {
                res.status(400).json({ error: "No audio file uploaded" });
                return;
            }
    
            const totalStartTime = Date.now();
            const originalFilePath = req.file.path;
            const oggFilePath = originalFilePath.replace(path.extname(originalFilePath), "_converted.ogg");
    
            console.log(`File uploaded: ${originalFilePath}`);
    
            await convertToOgg(originalFilePath, oggFilePath);
    
            fs.unlinkSync(originalFilePath);
    
            const transcribeStartTime = Date.now();
            const transcription = await transcribeAudio(oggFilePath, true);
            if (!transcription) {
                res.status(500).json({ error: "Failed to transcribe audio" });
                return;
            }
            const endTranscribeTime = Date.now();
    
            const gptStartTime = Date.now();
            const result = await sendMessageToAssistant("Текст пользователя: " + transcription);
            const endGptTime = Date.now();
    
            res.json({ status: "success", result: transformData(result) });
    
            const totalEndTime = Date.now();
    
            const totalExecuteMs = totalEndTime - totalStartTime;
            const gptExecuteMs = endGptTime - gptStartTime;
            const transcribeExecuteMs = endTranscribeTime - transcribeStartTime;
    
            const totalExecuteSec = (totalExecuteMs / 1000).toFixed(2);
            const gptExecuteSec = (gptExecuteMs / 1000).toFixed(2);
            const transcribeExecuteSec = (transcribeExecuteMs / 1000).toFixed(2);
    
            await logs.insertLog(
                transcription,
                JSON.stringify(result),
                `${transcribeExecuteSec} seconds`,
                `${gptExecuteSec} seconds`,
                `${totalExecuteSec} seconds`
            );
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Internal server error" });
        }
    });
    

    app.post("/get_streets", async (req: Request, res: Response) => {
        try {
            const { district, filter } = req.body;
            if (!district) {
                res.status(400).json({ error: "No district provided" });
                return;
            }
            const result = await getStreets("Київ", district, filter);
            res.status(200).json({ message: "success", result: result });
        } catch (err) {
            console.error(err);
            res.status(500).json({ error: "Internal server error" });
        }
    });

    app.post('/set_values', async (req: Request, res: Response) => {
        const { start, limit } = req.body;
        await updateLandMarkSheet(parseInt(start), parseInt(limit));
        res.status(200).json({ message: "success" });
    })

    app.get('/get_logs', (req, res) => {
        const filePath = path.join(__dirname, 'logs', 'logs.csv');
    
        fs.readFile(filePath, 'utf8', (err, data) => {
            if (err) {
                console.error('Ошибка при чтении файла:', err);
                return res.status(500).send('Ошибка при чтении файла.');
            }
    
            const utf8Data = '\uFEFF' + data;
    
            res.setHeader('Content-Disposition', 'attachment; filename="logs.csv"');
            res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    
            res.send(Buffer.from(utf8Data, 'utf8'));
        });
    });

    app.get('/get_offset_parsing', async (req, res) => {
        const offset = await redis.get('olx_offset') || '0'
        const dom_offset = await redis.get('dom_offset') || '0'
        res.status(200).json({ offset_olx: offset, dom_offset: dom_offset });
    })

    app.post('/set_offset_parsing_olx', async (req, res) => {
        const { offset } = req.body;
        await redis.set('olx_offset')(String(offset));
        res.status(200).json({ message: "success" });
    })

    app.post('/set_offset_parsing_dom', async (req, res) => {
        const { offset } = req.body;
        await redis.set('dom_offset')(String(offset));
        res.status(200).json({ message: "success" });
    })

    app.get('sikpped_categories', async (req, res) => {
        const skipped_categories_olx = await redis.get('skippedCategories') || [],
            skipped_categories_dom = (await redis.get('skipedCategoriesIteration'))?.split(',') || []
        res.status(200).json({ olx: skipped_categories_olx, dom: skipped_categories_dom });
    })

    app.post('/get_redis_data', async (req, res) => {
        const { key } = req.body;
        const data = await redis.get(key);
        res.status(200).json({ data: data, length: data?.length || 0 });
    })

    app.post('/clear-all-city-olx', async (req, res) => {
        const olx = OLX(redis);
        await olx.clearSkippedCategories();
        res.status(200).json({ message: "success" });
    })

    app.post('/clear-all-city-dom', async (req, res) => {
        const dom = DOMRia(redis);
        await dom.clearSkipedCategories();
        res.status(200).json({ message: "success" });
    })

    app.post('/test', async (req, res) => {
        const olx = OLX(redis);
        const _res = await olx.getRealEstateAds(0, 5);
        res.status(200).json({_res});
    })
}