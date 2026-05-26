import axios from "axios";
import dotenv from "dotenv";
import { transformParams } from "../transformJSON";
import { Ads, GeoWork, Realtors } from "../sql";
import { OfferParseType, RealtorType } from "./Types";
import extractRooms from "./extractRooms";
import is6MonthPassed from "./6MonthPassed";

dotenv.config();

export default function OLX(redis: any){
    class OLX {
        private URLs = {
            OFFERS: (adId?: string) => `https://www.olx.ua/api/v1/offers/${adId || ''}`,
            USERS: (userId: string) => `https://www.olx.ua/api/v1/users/${userId}`,
            CITIES: (regionId: number) => `https://www.olx.ua/api/v1/geo-encoder/regions/${regionId}/cities/?limit=10000`,
            USERPHONES: (offerId: string) => `https://www.olx.ua/api/v1/offers/${offerId}/limited-phones/`,
            PHOTO: (photoId: string) => `https://ireland.apollo.olxcdn.com:443/v1/files/${photoId}/image`
        }

        private categories: number[] = [1758, 1760, 330, 1602, 20, 1608];

        private typeAndAction = {
            1758: ['apartment', 'sale'],
            1760: ['apartment', 'rent'],
            // 1755: ['room', 'sale'],
            // 1756: ['room', 'rent'],
            330: ['house', 'rent'],
            1602: ['house', 'sale'],
            20: ['land', 'rent'],
            1608: ['land', 'sale'],
            // 28: ['garage', 'rent'],
            // 21: ['garage', 'sale']
        } as {[key: number]: [string, string]};

        private categoryString = {
            1758: 'Продаж квартир',
            1760: 'Довгострокова оренда квартир',
            // 1755: 'Продаж кімнат',
            // 1756: 'Довгострокова оренда кімнат',
            330: 'Довгострокова оренда будинків',
            1602: 'Продаж будинків',
            20: 'Оренда землі',
            1608: 'Продаж землі',
            // 28: 'Оренда гаражів, парковок',
            // 21: 'Продаж гаражів, парковок'
        } as {[key: number]: string};

        private stopExecute(otherArray: number[]): boolean {
            return !this.categories.every(category => otherArray.includes(category));
        }

        // private async getAccessToken() {
        //     const url = 'https://api.olx.ua/api/open/oauth/token';
        //     const params = new URLSearchParams();
        //     params.append('grant_type', 'client_credentials');
        //     params.append('client_id', process.env.OLX_CLIENT_ID || '');
        //     params.append('client_secret', process.env.OLX_CLIENT_SECRET || '');
        
        //     try {
        //         const response = await axios.post(url, params, {
        //             headers: {
        //                 'Content-Type': 'application/x-www-form-urlencoded',
        //             },
        //         });
                
        //         return response.data.access_token;
        //     } catch (error: any) {
        //         console.error('OLX -> getAccessToken || Error while getting access token:', error.response?.data || error.message);
        //         throw error;
        //     }
        // }

        private async getUserURL(userId: string, allInfo?: string) {
            const params = new URLSearchParams();
            params.append('grant_type', 'client_credentials');
            params.append('client_id', process.env.OLX_CLIENT_ID || '');
            params.append('client_secret', process.env.OLX_CLIENT_SECRET || '');
        
            const response = await axios.get(this.URLs.USERS(userId), {
                params,
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            });

            return allInfo ? response.data.data : response.data.data.user_ads_url;
        }

        private async getUserURLCall(userId: string, allInfo?: string): Promise<string> {
            try{
                return await this.getUserURL(userId, allInfo);
            } catch (error: any) {
                console.warn(`Error to get user URL and write, next attempt after 5 seconds. Error: ${error}`);
                await new Promise(resolve => setTimeout(resolve, 5000));
                return await this.getUserURLCall(userId, allInfo);
            }
        }


        private  checkIfArraysHaveSameElements(arr1: any[], arr2: any[]): boolean {
            return arr1.every(element => arr2.includes(element));
        }
        

        private async setSkippedCategories(cityIds: number[]) {
            try{
                for (const category of this.categories) {
                    const categoryB = (await redis.get(`skipCitiesInCategory_${category}b`))?.split(',') || [],
                        categoryP = (await redis.get(`skipCitiesInCategory_${category}p`))?.split(',') || [];

                    if (this.checkIfArraysHaveSameElements(categoryB, cityIds) && this.checkIfArraysHaveSameElements(categoryP, cityIds)) {
                        const skippedCategories = (await redis.get('skipedCategories'))?.split(',') || [];
                        await redis.set('skipedCategories')(skippedCategories.concat(String(category)).join(','));
                    }
                }
            } catch (error: any) {
                console.error('OLX -> setSkippedCategories || Error while setting skipped categories:', error.response?.data || error.message);
            }
        }

        async clearSkippedCategories() {
            try{
                await redis.set('skipedCategories')('');

                for (const category of this.categories) {
                    for (const type of ['b', 'p']) {
                        await redis.set(`skipCitiesInCategory_${category}${type}`)('');
                    }
                }
            } catch (error: any) {
                console.error('OLX -> clearSkippedCategories || Error while clearing skipped categories:', error.response?.data || error.message);
            }
        }

        private async getAdDetails(ad: any) {
            try {
                const ads = Ads(),
                    geo = GeoWork(),
                    alreadyExistsAds = await ads.getIDRTOfAllAds('OLX'),

                skippedCatogories = (await redis.get(`skipCitiesInCategory_${ad.category.id}${ad.business ? 'b' : 'p'}`))?.split(',') || [],
                adIds = alreadyExistsAds ? Object.keys(alreadyExistsAds) : [],
        
                stringAdId: string = (ad.id).toString();

                if (is6MonthPassed(ad.created_time)) {
                    skippedCatogories.push((ad.location.city.id).toString());
                    await redis.set(`skipCitiesInCategory_${ad.category.id}${ad.business ? 'b' : 'p'}`)(skippedCatogories.join(','));
                    return;
                }

                if (adIds.includes(stringAdId) && alreadyExistsAds[stringAdId] === ad.last_refresh_time) return;

                const url = await this.getUserURLCall(ad.user.id),
                    params = transformParams(ad.params),
                    cityID = await geo.getDOMCityIdByOLX(ad.location?.city?.name),
                    [type, action] = this.typeAndAction[ad.category.id];

                const structure = {
                    ad_id: ad.id,
                    title: ad.title,
                    source: 'OLX',
                    price: params.price.value.value,
                    currency: params.price.value.currency,
                    type: type,
                    action: action,
                    residential_complex: params.zkh?.value?.label || null,
                    city_id: cityID || null,
                    district_id: await geo.getDOMDistrictIdByOLX(ad.location?.district?.name, cityID) || null,
                    region_id: await geo.getDOMRegionIdByOLX(ad.location?.region?.name) || null,
                    street: null,
                    house_number: null,
                    floors: params.total_floors?.value.key || null,
                    floor: params.floor?.value.key || null,
                    total_area: params.total_area?.value.key || null,
                    rooms: extractRooms(params.number_of_rooms_string?.value.label) || null,
                    map_position: JSON.stringify([ad.map.lat, ad.map.lon]),
                    landmark: null,
                    ad_link: ad.url,
                    description: ad.description ?? '',
                    main_photo: this.URLs.PHOTO(ad.photos[0]?.filename) || null,
                    photos: JSON.stringify(ad.photos.map((p: any) => this.URLs.PHOTO(p.filename))) || null,
                    author_id: ad.user.id,
                    author_link: url,
                    e_oselya: params.eoselia?.value.key || null,
                    refresh_time: ad.last_refresh_time ?? ad.created_time
                } as OfferParseType;

                adIds.includes(stringAdId) ?
                    await ads.updateExistsOffer(structure) :
                        await ads.writeOffer(structure);

            } catch (error: any) {
                console.error(`OLX -> getAdDetails || Error while getting details of ad "${ad.id}":`, error.response?.data || error.message);
            }
        }
        
        private async getAdsCall(cityId: number, category: number, owner_type: string, offset: number, limit: number){
            try{
                await this.getAds(cityId, category, owner_type, offset, limit);
            } catch (error: any) {
                console.warn(`Error to get ads and write, next attempt after 5 seconds. Error: ${error}`);
                await new Promise(resolve => setTimeout(resolve, 5000));
                await this.getAdsCall(cityId, category, owner_type, offset, limit);
            }
        }

        private async getAds(cityId: number, category: number, owner_type: string, offset: number, limit: number) {
            const skip = (await redis.get(`skipCitiesInCategory_${category}${owner_type === 'business' ? 'b' : 'p'}`))?.split(',') || [];

            if (!skip.includes(String(cityId))) {
                const response = await axios.get(this.URLs.OFFERS(), {
                    headers: {
                        'Accept-Language': 'uk',
                    },
                    params: {
                        category_id: category,
                        offset: offset || 0,
                        limit: limit || 50,
                        region_id: 25,
                        city_id: cityId,
                        owner_type: owner_type,
                        sort_by: 'created_at:desc'
                    },
                });
        
                const ads = response.data.data;
                console.log(`🔹 (${owner_type}) Found ${ads.length} offers in city ${cityId} of categories ${this.categoryString[category]}.`);
    
                if (!ads.length){
                    if (!skip.includes(String(cityId))){
                        await redis.set(`skipCitiesInCategory_${category}${owner_type === 'business' ? 'b' : 'p'}`)(skip.concat(cityId).join(','));
                    }
    
                    console.log(`🔹 City (${cityId}) in category (${this.categoryString[category]}) ${owner_type} skipped, because ads not found`);
                }
                else {
                    for (const ad of ads) {
                        const skippedCatogories = (await redis.get('skipedCategories'))?.split(',') || [],
                            skippedCityB = (await redis.get(`skipCitiesInCategory_${category}b`))?.split(',') || [],
                            skippedCityP = (await redis.get(`skipCitiesInCategory_${category}p`))?.split(',') || [];
        
                        if (skippedCatogories.includes(String(category)) 
                            || skippedCityP.includes(String(cityId)) 
                            || skippedCityB.includes(String(category)) 
                            || skippedCityP.includes(String(cityId))) continue;
        
                        await this.getAdDetails(ad);
                    }
                }
            }

        }


        async getRealEstateAds(offset: number, limit: number) {
            try {
                const cities = await axios.get(this.URLs.CITIES(25)),
                    cityIds = cities.data.data.map((c: any) => c.id),

                    skipedCategories = (await redis.get('skipedCategories'))?.split(',') || [];

                for (const category of this.categories) {
                    if (skipedCategories.includes(String(category))) {
                        console.log(`Category ${category} skipped`);
                        continue;
                    }

                    
                    for (const cityId of cityIds) {
                        const citySkippedB = (await redis.get(`skipCitiesInCategory_${category}b`))?.split(',') || [],
                        citySkippedP = (await redis.get(`skipCitiesInCategory_${category}p`))?.split(',') || [];
                        
                        if (citySkippedB.includes(String(category)) && citySkippedP.includes(String(cityId))) {
                            console.log(`City ${cityId} skipped in category ${category}`);
                            continue;
                        }
                        
                        for (const type of ['business', 'private']) {
                            await this.getAdsCall(cityId, category, type, offset, limit);
                        }

                    }

                    this.setSkippedCategories(cityIds);
                }


                return this.stopExecute((await redis.get('skipedCategories'))?.split(',') || []);
            } catch (error: any) {
                console.error(`${extractRooms(error)} OLX -> getRealEstateAds || Error getting real estate ads: `, error.response?.data || error.message);
                await new Promise(resolve => setTimeout(resolve, 5000));
                await this.getRealEstateAds(offset, limit);
                return true;
            }
        }

        async writeRealtorsAndJustAuthors() {
            try {
                const realtors = Realtors(),
                    _realtors = await realtors.detectRealtorsFromOffers('OLX');
                
                if (Object.keys(_realtors).length) {
                    console.log('Write OLX realtors...');
                    const allRealtors = await realtors.getAllRealtorsIDs('OLX');
                    for (const [author_id, occurrences] of Object.entries(_realtors)) {
                            const userData = await this.getUserURL(author_id, 'get_all_data');
        
                        const structure = {
                            url: userData.user_ads_url,
                            user_id: parseInt(author_id),
                            name: userData.name,
                            platform: 'OLX',
                            phone: null,
                            ads_count: occurrences
                        } as RealtorType;
        
                        if (Array.isArray(allRealtors)) {
                            if (!allRealtors.includes(parseInt(author_id))) {
                                await realtors.writeRealtor(structure);
                            } else {
                                await realtors.updateExistsRealtor(structure);
                            }
                        } else {
                            await realtors.writeRealtor(structure);
                        }

                        await new Promise(resolve => setTimeout(resolve, 1000));
                    }
                }

                console.log('Write OLX just authors...');
                await realtors.writeJustAuthorAds('OLX');
        
            } catch (error: any) {
                console.error('OLX -> writeRealtorsAndJustAuthors || Error while writing realtors and just authors: ', error.response?.data || error.message);
                return false;
            }
        }
        
    }

    return new OLX();
}

// id, source, price, currency, type, residential_complex, action, city, district, street(NULL), house_number(NULL), floors, floor, total_area, map_position, landmark (NULL), ad_link, description, created_time, main_photo, photos, author_link, e_oselya
// const resonse = {} as any,
//     params = {} as any;

// const structure = {
//     id: resonse.data.data.id,
//     source: 'olx',
//     price: params.price.value.value,
//     currency: params.price.value.currency,
//     type: resonse.sale.or.rent, // !!
//     action: resonse.get.from.category, // !!
//     residential_complex: params.zkh.value.label,
//     city: resonse.data.data.location.city,
//     district: resonse.data.data.location.district.name,
//     street: undefined,
//     house_number: undefined,
//     floors: params.total_floors.value.key,
//     floor: params.floor.value.key,
//     total_area: params.total_area.value.key,
//     rooms: params.number_of_rooms_string.value.key,
//     map_position: [resonse.data.data.map.lat, resonse.data.data.map.lon],
//     landmark: undefined,
//     ad_link: resonse.data.data.url,
//     description: resonse.data.data.description,
//     created_time: resonse.data.data.created_time,
//     main_photo: resonse.data.data.photos[0].filename,
//     photos: resonse.data.data.photos,
//     author_link: resonse.get.from.another_function, // !!
//     e_oselya: params.eoselia.value.key
// }

// +---------------------+-----------------+------+-----+---------+----------------+
// | Field               | Type            | Null | Key | Default | Extra          |
// +---------------------+-----------------+------+-----+---------+----------------+
// | id                  | bigint unsigned | NO   | PRI | NULL    | auto_increment |
// | source              | varchar(255)    | YES  |     | NULL    |                | olx
// | type                | varchar(255)    | YES  |     | NULL    |                | response.data.data.params[1].value.key
// | action              | varchar(255)    | YES  |     | NULL    |                | CAN GIVE FROM response.data.data.title & response.data.data.description
// | price               | decimal(15,2)   | YES  |     | NULL    |                | params.price.value.value
// | currency            | varchar(255)    | YES  |     | NULL    |                | params.price.value.currency
// | residential_complex | varchar(255)    | YES  |     | NULL    |                | params.zkh.value.label (ex. ЖК Паркова вежа) 
// | city                | varchar(255)    | YES  |     | NULL    |                | response.data.data.location.city
// | district            | varchar(255)    | YES  |     | NULL    |                | response.data.data.location.district.name !!! POSSIBLY UNDEFINED
// | street              | varchar(255)    | YES  |     | NULL    |                | undefined
// | house_number        | varchar(255)    | YES  |     | NULL    |                | undefined
// | floors              | int             | YES  |     | NULL    |                | params.total_floors.value.key
// | floor               | int             | YES  |     | NULL    |                | params.floor.value.key
// | total_area          | decimal(8,2)    | YES  |     | NULL    |                | params.total_area.value.key
// | rooms               | int             | YES  |     | NULL    |                | params.number_of_rooms_string.value.key || label
// | map_position        | varchar(255)    | YES  |     | NULL    |                | response.data.data.map.lat && response.data.data.map.lon
// | landmark            | varchar(255)    | YES  |     | NULL    |                | possibly undefined
// | ad_link             | varchar(255)    | YES  |     | NULL    |                | response.data.data.url
// | description         | text            | YES  |     | NULL    |                | response.data.data.description
// | publish_date        | timestamp       | YES  |     | NULL    |                | response.data.data.pushup_time
// | main_photo          | varchar(255)    | YES  |     | NULL    |                | response.data.data.photos[0].filename
// | photos              | text            | YES  |     | NULL    |                | response.data.data.photos
// | author_link         | varchar(255)    | YES  |     | NULL    |                | from another function
// | e_oselya            | tinyint(1)      | YES  |     | NULL    |                | params.eoselia.value.key
// | complaints          | text            | YES  |     | NULL    |                | wtf??
// | created_at          | timestamp       | YES  |     | NULL    |                | response.data.data.created_time
// | updated_at          | timestamp       | YES  |     | NULL    |                | response.data.data.last_refresh_time
// +---------------------+-----------------+------+-----+---------+----------------+


// 1758: 'Продаж квартир',
// 1760: 'Довгострокова оренда квартир',
// 1755: 'Продаж кімнат',
// 1756: 'Довгострокова оренда кімнат',
// 330: 'Довгострокова оренда будинків',
// 1602: 'Продаж будинків',
// 20: 'Оренда землі',
// 1608: 'Продаж землі',
// 28: 'Оренда гаражів, парковок',
// 21: 'Продаж гаражів, парковок'

// params = {'offset': '0', 'limit': '40', 'currency': 'USD', 'sort_by': 'created_at:desc',
//     'filter_refiners': 'spell_checker',
//     'sl': '194cd624c97xfa760b9'
//     }