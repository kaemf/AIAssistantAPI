import * as fs from 'fs';
import getSheetData from './getSheetData';

class DataForCompute{
    private path = [ './src/json/param.json', './src/json/olx_parc.json' ];
    private sheetsName = {
        './src/json/param.json': 'GPT_param',
        './src/json/olx_parc.json': 'olx_parc'
    } as {[key: string]: string};
    private ranges = {
        './src/json/param.json': {start: 'A1', end: 'J43'},
        './src/json/olx_parc.json': {start: 'A1', end: 'B3'}
    } as {[key: string]: {start: string, end: string}};

    private ReadData(filePath: string){
        try {
            if (fs.existsSync(filePath)) {
                const rawData = fs.readFileSync(filePath, 'utf8');
                return JSON.stringify(JSON.parse(rawData));
            }
            else return null;
        } catch (err) {
            throw new Error("Ошибка чтения файла: " + err);
        }
    }

    private WriteFile(filePath: string, data: string){
        try {
            const jsonData = JSON.stringify(data);
            fs.writeFileSync(filePath, jsonData, 'utf8');
        } catch (err) {
            throw new Error("Ошибка записи в файл: " + err);
        }
    }

    public async GetData(filePath: string){
        try {
            if (this.path.includes(filePath)){
                const data = this.ReadData(filePath);
    
                if (!data){
                    const dataToWrite = await getSheetData(this.sheetsName[filePath], this.ranges[filePath]);
    
                    this.WriteFile(filePath, dataToWrite);
    
                    return JSON.stringify(dataToWrite);
                }
                else return data;
            }
            else throw new Error("GetData(). Неизвестный путь: " + filePath);
        } catch (err) {
            throw new Error("GetData(). Ошибка чтения файла: " + err);
        }
    }

    public async UpdateData(filePath: string){
        try {
            if (this.path.includes(filePath)){
                const data = await getSheetData(this.sheetsName[filePath], this.ranges[filePath]);

                this.WriteFile(filePath, data);

                return JSON.stringify(data);
            }
        } catch (err) {
            throw new Error("Ошибка чтения файла: " + err);
        }
    }
}

const ComputeFData = new DataForCompute();

export default ComputeFData;