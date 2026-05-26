import dotenv from "dotenv";

dotenv.config();

export default async function getSheetData(sheetName: string, range: {start: string, end: string}) {
    try{
        const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${process.env.SPREED_SHEED_ID}/values/${sheetName}!${range.start}:${range.end}?key=${process.env.GOOGLE_SHEET_KEY}`);
        return response.json();
    } catch (error) {
        return error;
    }
}