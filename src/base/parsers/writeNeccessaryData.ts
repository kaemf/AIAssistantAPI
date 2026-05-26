import path from 'path';
import * as XLSX from 'xlsx';
import { GeoWork } from '../sql';
import axios from "axios";

const filePath = path.join(__dirname, 'olx_ua.xlsx');
const workbook = XLSX.readFile(filePath);
const worksheet = workbook.Sheets[workbook.SheetNames[0]];

// Преобразуем в массив объектов
const rows = XLSX.utils.sheet_to_json<{ city_id: number; city_name: string; region_id: number }>(worksheet);

// Функция поиска
function findCityId(regionId: number, cityName: string): number | null {
    const match = rows.find(row =>
        row.region_id === regionId &&
        (row.city_name).toLowerCase() === cityName.toLowerCase()
    );
    return match ? match.city_id : null;
}


export default async function writeNeccessaryData() {
    try{
        const result = await axios.get(`https://www.olx.ua/api/v1/geo-encoder/regions/${24}/cities/?limit=10000`);
        return result.data;
    } catch (error) {
        console.error('Error while getting cities:', error);
    }
    // const geo = GeoWork();
    // const cities = await geo.getCities();

    // for (const row of cities) {

    //     const outiD = findCityId(await geo.getOLXRegion(row.region_id), row.name);

    //     if (outiD) {
    //         await geo.writeIdCity(outiD, row.name, row.region_id);
    //     }
    //     else continue;

    // }
}