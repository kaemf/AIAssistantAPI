import initDB from "./init/db";
import { format } from "fast-csv";
import fs from "fs";
import path from "path";
import { OfferParseType, RealtorType } from "./parsers/Types";

export default function Logs(){
    class LogsSQL{
        private db = initDB();

        private async writeIntoCSV() {
            const directoryPath = path.join(__dirname, 'logs');
            const filePath = path.join(path.join(__dirname, 'logs'), 'logs.csv');
        
            try {
                if (!fs.existsSync(directoryPath)) {
                    console.log('Directory does not exist. Creating...');
                    fs.mkdirSync(directoryPath, { recursive: true });
                    console.log('Directory created.');
                }
        
                const csvStream = format({ headers: true });
                const writableStream = fs.createWriteStream(filePath);
        
                csvStream.pipe(writableStream);
        
                const [rows]: any[] = await this.db.query("SELECT * FROM responses");
        
                rows.forEach((row: any) => csvStream.write(row));
        
                csvStream.end();
                console.log("CSV successfully updated.");
            } catch (error) {
                console.error("LogsSQL -> writeIntoCSV. || Error while writing into CSV:", error);
            } finally {
                const toClose = await this.db.getConnection();
                toClose.release();
            }
        }

        async insertLog(input: string, output: string, transcribeTime: string, gptTime: string, totalTime: string){
            try{
                await this.db.execute(`INSERT INTO responses (input, output, transcribe_time, gpt_time, total_time) VALUES (?, ?, ?, ?, ?);`, [input, output, transcribeTime, gptTime, totalTime]);
                await this.writeIntoCSV();
            } catch (error) {
                console.error('LogsSQL -> insertLog. || Error while insert log:', error);
            } finally {
                const toClose = await this.db.getConnection();
                toClose.release();
            }
        }
    }

    return new LogsSQL();
}

export function Ads(){
    class AdsSQL{
        private db = initDB();

        // IDRT - ID and Refresh Time
        async getIDRTOfAllAds(platform: string) {
            try {
                const [rows]: any[] = await this.db.query(
                    `SELECT ad_id, refresh_time FROM raw_offers WHERE source = '${platform}'`
                );

                if (rows.length === 0) {
                    return {};
                }
        
                const result = rows.reduce((acc: Record<number, string>, row: { ad_id: number, refresh_time: string }) => {
                    acc[row.ad_id] = row.refresh_time;
                    return acc;
                }, {} as Record<number, string>);
        
                return result;
            } catch (error) {
                console.error('AdsSQL -> GetIDRTOfAllAds. || Error while getting offers:', error);
                return {};
            }
        }

        async writeOffer(toWrite: OfferParseType){
            try {
                await this.db.query("INSERT INTO raw_offers (ad_id, title, source, price, currency, type, action, residential_complex, city_id, district_id, region_id, street, house_number, floors, floor, total_area, rooms, map_position, landmark, ad_link, description, main_photo, photos, author_id, author_link, e_oselya, refresh_time) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", 
                    Object.values(toWrite));
                
                // console.log('Offer written successfully.');
            } catch (error) {
                console.error('AdsSQL -> WriteOffer. || Error while writing offer:', error);
            }
        }

        async updateExistsOffer(toWrite: OfferParseType){
            try {
                await this.db.query(
                    `UPDATE raw_offers SET ${Object.keys(toWrite).filter(key => key !== 'ad_id' && key !== 'source').map(key => `${key} = ?`).join(', ')} WHERE ad_id = ?`,
                    [...Object.values(toWrite).filter((_, index) => index !== Object.keys(toWrite).indexOf('ad_id') && index !== Object.keys(toWrite).indexOf('source')), toWrite.ad_id]
                );

                // console.log('Offer updated successfully.');
            } catch (error) {
                console.error('AdsSQL -> UpdateExistedOffer. || Error while updating offer:', error);
            }
        }
    }

    return new AdsSQL();
}

export function Realtors() {
    class RealtorsSQL {
        private db = initDB();

        async detectRealtorsFromOffers(platform: string) {
            try {
                const [rows]: any[] = await this.db.query(
                    `SELECT author_id, COUNT(*) AS occurrences
                    FROM raw_offers
                    WHERE source = '${platform}'
                    GROUP BY author_id
                    HAVING COUNT(*) > 3;
                    `
                );

                if (!rows.length) {
                    return {};
                }
        
                const result = rows.reduce((acc: Record<number, number>, row: { author_id: number, occurrences: number }) => {
                    acc[row.author_id] = row.occurrences;
                    return acc;
                }, {} as Record<number, number>);
        
                return result;
            } catch (error) {
                console.error('RealtorsSQL -> detectRealtorsFromOffers. || Error while getting realtors:', error);
                return {};
            }
        }

        private async detectJustAuthorsFromOffers(platform: string) {
            try {
                const [rows]: any[] = await this.db.query(
                    `SELECT author_id
                    FROM raw_offers
                    WHERE source = ?
                    AND author_id NOT IN (
                        SELECT author_id
                        FROM raw_offers
                        WHERE source = ?
                        GROUP BY author_id
                        HAVING COUNT(*) > 3
                    )
                    `, [platform, platform]
                );

                if (!rows.length) {
                    return {};
                }
        
                return rows.map((row: { author_id: number }) => row.author_id);
            } catch (error) {
                console.error('RealtorsSQL -> detectJustAuthorsFromOffers. || Error while getting just authors:', error);
                return {};
            }
        }

        async getAllRealtorsIDs(platform: string) {
            try {
                const [rows]: any[] = await this.db.query(`SELECT user_id FROM realtors WHERE platform = '${platform}'`);
        
                if (!rows.length) {
                    return {};
                }
        
                return rows.map((row: { user_id: number }) => row.user_id);
            } catch (error) {
                console.error('RealtorsSQL -> GetRealtors. || Error while getting realtors:', error);
                return {};
            }
        }

        // async getAllJustAuthorsIDs() {
        //     try {
        //         const [rows]: any[] = await this.db.query("SELECT user_id FROM just_authors");
        
        //         if (!rows.length) {
        //             return {};
        //         }
        
        //         return rows.map((row: { user_id: number }) => row.user_id);
        //     } catch (error) {
        //         console.error('RealtorsSQL -> GetJustAuthors. || Error while getting just authors:', error);
        //         return {};
        //     }
        // }

        async writeRealtor(toWrite: RealtorType){
            try {
                await this.db.query("INSERT INTO realtors (url, user_id, name, platform, phone, ads_count) VALUES (?, ?, ?, ?, ?, ?)", 
                    Object.values(toWrite));

                await this.db.query(`
                    DELETE FROM offers
                    WHERE author_id = ? AND source = ?
                    AND author_id IN (
                        SELECT author_id FROM realtors WHERE user_id = ? AND platform = ?
                    );
                `, [toWrite.user_id, toWrite.platform, toWrite.user_id, toWrite.platform]);
                
                // console.log('Realtor written successfully.');
            } catch (error) {
                console.error('RealtorsSQL -> WriteRealtor. || Error while writing realtor:', error);
            }
        }

        async updateExistsRealtor(toWrite: RealtorType){
            try {
                await this.db.query(
                    `UPDATE realtors SET name = ?, ads_count = ? WHERE user_id = ? AND platform = ?`,
                    [toWrite.name, toWrite.ads_count, toWrite.user_id, toWrite.platform]
                );
                
                // console.log('Realtor updated successfully.');
            } catch (error) {
                console.error('RealtorsSQL -> UpdateExistedRealtor. || Error while updating realtor:', error);
            }
        }

        async writeJustAuthorAds(platform: string) {
            try {
                const authors = await this.detectJustAuthorsFromOffers(platform);

                console.log('Just authors:', authors);

                if (!authors.length) {
                    return;
                }

                for (const author of authors) {
                    // 1. Получаем все raw-объявления автора
                    const [rawOffers]: any[] = await this.db.query(
                        `SELECT * FROM raw_offers WHERE author_id = ? AND source = ?`,
                        [author, platform]
                    );
                
                    if (rawOffers.length === 0) continue;
                
                    // 2. Получаем существующие ad_id для всех объявлений автора за один запрос
                    const adIds = rawOffers.map((o: any) => o.ad_id);
                    const [existingRows]: any[] = await this.db.query(
                        `SELECT ad_id FROM offers WHERE ad_id IN (?) AND source = ?`,
                        [adIds, platform]
                    );
                    const existingAdIds = new Set(existingRows.map((row: any) => row.ad_id));
                
                    // 3. Готовим данные для batch вставки/обновления
                    const fields = [
                        'ad_id', 'title', 'source', 'price', 'currency', 'type', 'action', 'residential_complex',
                        'city_id', 'district_id', 'street', 'house_number', 'floors', 'floor', 'total_area', 'rooms',
                        'map_position', 'landmark', 'ad_link', 'description', 'created_at', 'updated_at', 'main_photo',
                        'photos', 'author_id', 'author_link', 'e_oselya', 'refresh_time', 'irrelevance'
                    ];
                
                    const values: any[][] = [];
                    const updateValues: any[][] = [];
                
                    for (const offer of rawOffers) {
                        // Если объявления уже есть в базе, обновляем их
                        if (existingAdIds.has(offer.ad_id)) {
                            const updateRow = fields.map(f => offer[f]);
                            updateValues.push(updateRow);
                        } else {
                            // Если объявления нет, добавляем новое
                            const row = fields.map(f => offer[f]);
                            values.push(row);
                        }
                    }
                
                    if (values.length > 0) {
                        // 4. Формируем запрос для вставки новых данных
                        const placeholders = values.map(() => `(${fields.map(() => '?').join(',')})`).join(',\n');
                        const queryInsert = `
                            INSERT INTO offers (${fields.join(', ')})
                            VALUES ${placeholders}
                        `;
                        await this.db.query(queryInsert, values.flat());
                    }
                
                    if (updateValues.length > 0) {
                        // 5. Формируем запрос для обновления существующих данных
                        const updatePlaceholders = updateValues.map(() => `(${fields.map(() => '?').join(',')})`).join(',\n');
                        const updateClause = fields
                            .filter(f => f !== 'ad_id' && f !== 'source') // ключи не обновляем
                            .map(f => `${f} = VALUES(${f})`)
                            .join(', ');
                
                        const queryUpdate = `
                            INSERT INTO offers (${fields.join(', ')})
                            VALUES ${updatePlaceholders}
                            ON DUPLICATE KEY UPDATE ${updateClause}
                        `;
                        await this.db.query(queryUpdate, updateValues.flat());
                    }
                }                
                
                // console.log('Just author written successfully.');
            } catch (error) {
                console.error('RealtorsSQL -> WriteJustAuthor. || Error while writing just author:', error);
            }
        }
    }

    return new RealtorsSQL();
}

export function GeoWork(){
    class GeoSQL{
        private db = initDB();

        async getCities(){
            try {
                const [rows]: any[] = await this.db.query(`SELECT name, region_id FROM cities WHERE olx_id IS NULL`);

                if (!rows.length) {
                    return {};
                }

                return rows;
            } catch (error) {
                console.error('GeoSQL -> GetCities. || Error while getting cities:', error);
            }
        }

        async getOLXRegion(domRegion: number){
            try {
                const [rows]: any[] = await this.db.query(`SELECT olx_id FROM regions WHERE id = ?`, [domRegion]);

                if (!rows.length) {
                    return null;
                }

                return rows[0].olx_id;
            } catch (error) {
                console.error('GeoSQL -> GetOLXRegion. || Error while getting OLX region:', error);
            }
        }

        async writeIdCity(olx_id: number, name: string, regiond_id: number){
            try {
                await this.db.query(`UPDATE cities SET olx_id = ? WHERE name = ? AND region_id = ?`, [olx_id, name, regiond_id]);
            } catch (error) {
                console.error('GeoSQL -> WriteIdCity. || Error while writing id city:', error);
            }
        }

        async getDOMCityIdByOLX(cityName: string){
            try {
                const [rows]: any[] = await this.db.query(`SELECT id FROM cities WHERE name = ?`, [cityName]);

                if (!rows.length) {
                    return null;
                }                

                return rows[0].id;
            } catch (error) {
                console.error('GeoSQL -> GetDOMCityId. || Error while getting DOM city id:', error);
                return null;
            }
        }

        async getDOMRegionIdByOLX(regionName: string){
            try {
                const [rows]: any[] = await this.db.query(`SELECT id FROM regions WHERE name = ?`, [regionName.replace('область', '').trim()]);

                if (!rows.length) {
                    return null;
                }

                return rows[0].id;
            } catch (error) {
                console.error('GeoSQL -> GetDOMRegionId. || Error while getting DOM region id:', error);
                return null;
            }
        }

        async getDOMDistrictIdByOLX(districtName: string, cityId: number){
            try {
                const [rows]: any[] = await this.db.query(`SELECT id FROM districts WHERE name = ? AND city_id = ?`, [districtName, cityId]);

                if (!rows.length) {
                    return null;
                }

                return rows[0].id;
            } catch (error) {
                console.error('GeoSQL -> GetDOMDistrictId. || Error while getting DOM district id:', error);
                return null;
            }
        }
    }

    return new GeoSQL();
}