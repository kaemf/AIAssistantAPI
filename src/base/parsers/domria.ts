import axios from 'axios';
import city_id from '../local/city';
import district_id from '../local/district';
import { OfferParseType, RealtorType } from './Types';
import extractRooms from './extractRooms';
import region_id from '../local/region';
import { Ads, Realtors } from '../sql';
import titleGenerator from './titleGenerator';
import is6MonthPassed from './6MonthPassed';

export default function DOMRia(redis: any) {
    class DOMRia {
        private params = [
            { realty_type: '2', operation: '1' },
            { realty_type: '2', operation: '3' },
            { realty_type: '5', operation: '1' },
            { realty_type: '5', operation: '3' },
            { realty_type: '25', operation: '1' },
            { realty_type: '25', operation: '3' },
            { realty_type: '27', operation: '1' },
            { realty_type: '27', operation: '3' },
            { realty_type: '28', operation: '1' },
            { realty_type: '28', operation: '3' },
            { realty_type: '29', operation: '1' },
            { realty_type: '29', operation: '3' }
        ];

        private iterations = Array.from({ length: this.params.length }, (_, index) => index);

        private type = {
            '2': 'apartment',
            '5': 'house',
            '25': 'land',
            '27': 'land',
            '28': 'land',
            '29': 'land',
            '31': 'garage',
            '34': 'garage'
        } as { [key: string]: string };

        private action = {
            '1': 'sale',
            '3': 'rent'
        } as { [key: string]: string };

        private stopExecute(otherArray: number[]): boolean {
            return !this.iterations.every(category => otherArray.includes(category));
        }

        async clearSkipedCategories() {
            await redis.set('skipedCategoriesIteration')('');
        }
    
        async getItemsList(page: string) {
            let iteration: number = 0,
                zeroCategory: boolean[] = [];
            const ads = Ads(),
                adsItems = await ads.getIDRTOfAllAds('DOMRIA'),
                skipedCategories = (await redis.get('skipedCategoriesIteration'))?.split(',') || [];
            
            for (const param of this.params) {
                if (skipedCategories.includes(String(iteration))) continue;

                const params = {
                    addMoreRealty: 'false',
                    excludeSold: '1',
                    state_id: '10',
                    limit: '1000',
                    price_cur: '1',
                    wo_dupl: '1',
                    complex_inspected: '0',
                    sort: 'created_at',
                    period: '0',
                    notFirstFloor: '0',
                    notLastFloor: '0',
                    with_map: '0',
                    photos_count_from: '0',
                    firstIteraction: 'false',
                    fromAmp: '0',
                    client: 'searchV2',
                    type: 'list',
                    page: page,
                    ...param
                };
                const response = await axios.get('https://dom.ria.com/node/searchEngine/v2/', { params });
                const data = response.data;

                console.log(`(it: ${iteration}) Found ${(data.items).length} of ${data.count} offers of categories ${this.type[param.realty_type]} ${this.action[param.operation]}.`);

                if ((data.items).length === 0) {
                    zeroCategory.push(false);
                    continue;
                }
                else zeroCategory.push(true);
    
                for (const item of data.items) {
                    const skippedCatogories = (await redis.get('skipedCategories'))?.split(',') || [];
                    if (skippedCatogories.includes(String(iteration))) continue;

                    await this.getOfferCall(item, adsItems, iteration);
                }

                iteration++;
            }

            return this.stopExecute(skipedCategories) && zeroCategory.includes(true);
        }

        async getOfferCall(offerId: number, alreadyExistsAds: {[key: string]: string}, iteration: number): Promise<void> {
            try{
                await this.getOffer(offerId, alreadyExistsAds, iteration);
            } catch (error) {
                console.warn(`Error to get offer details and write, next attempt after 10 seconds. Error: ${error}`);
                await new Promise((resolve) => setTimeout(resolve, 10000));
                await this.getOfferCall(offerId, alreadyExistsAds, iteration);
            }
        }
    
        async getOffer(offerId: number, alreadyExistsAds: {[key: string]: string}, iteration: number): Promise<void> {
            const response = await axios.get(`https://dom.ria.com/realty/data/${offerId}?lang_id=4&key=`);
            const data = response.data,

            ads = Ads(),
            adIds = alreadyExistsAds ? Object.keys(alreadyExistsAds) : [],

            stringAdId: string = String(data.realty_id);
            
            let skippedCatogories = (await redis.get('skipedCategoriesIteration'))?.split(',') || [];

            if (is6MonthPassed(data.publishing_date)) {
                skippedCatogories.push(iteration);
                await redis.set('skipedCategoriesIteration')(skippedCatogories.join(','));
                return;
            }

            if (adIds.includes(stringAdId) && alreadyExistsAds[stringAdId] === data.publishing_date) return;

            const structure = {
                ad_id: data.realty_id,
                title: titleGenerator(this.type[data.realty_type_id], this.action[data.advert_type_id], region_id[data.state_name_uk], data.street_name_uk, data.building_number_str),
                source: 'DOMRIA',
                price: data.price_total,
                currency: 'USD',
                type: this.type[data.realty_type_id],
                action: this.action[data.advert_type_id],
                residential_complex: data.user_newbuild_name_uk || null,
                city_id: data.city_id || null,
                district_id: data.district_id || null,
                region_id: data.state_id || null,
                street: data.street_name_uk || null,
                house_number: data.building_number_str || null,
                floors: data.floors_count || null,
                floor: data.floor || null,
                total_area: data.total_square_meters || null,
                rooms: extractRooms(data.rooms_count) || null,
                map_position: JSON.stringify((data.location || null)?.split(',')) || null,
                landmark: null,
                ad_link: `https://dom.ria.com/uk/${data.beautiful_url}`,
                description: data.description_uk,
                main_photo: data.main_photo ? `https://cdn.riastatic.com/photos/${data.main_photo.replace('.jpg', 'xl.webp')}` : null,
                photos: JSON.stringify(
                    Object.values(data.photos)
                      .map((photo: any) =>
                        photo?.file
                          ? `https://cdn.riastatic.com/photos/${photo.file.replace('.jpg', 'xl.webp')}`
                          : null
                      )
                      .filter(Boolean)
                  ) || null,
                author_id: data.user_id,
                author_link: `https://dom.ria.com/uk/realtor-${data.user_id}.html`,
                e_oselya: null,
                refresh_time: data.publishing_date
            } as OfferParseType;
    
            adIds.includes(stringAdId) ?
                    await ads.updateExistsOffer(structure) :
                        await ads.writeOffer(structure);
        }

        async writeRealtorsAndJustAuthors() {
            try {
                const realtors = Realtors(),
                    _realtors = await realtors.detectRealtorsFromOffers('DOMRIA');

                if (Object.keys(_realtors).length) {
                    console.log('Write DOMRIA realtors...');
                    const allRealtors = await realtors.getAllRealtorsIDs('DOMRIA');
                    for (const [author_id, occurrences] of Object.entries(_realtors)) {
        
                        const structure = {
                            url: `https://dom.ria.com/uk/realtor-${author_id}.html`,
                            user_id: parseInt(author_id),
                            name: null,
                            platform: 'DOMRIA',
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
                    }
                }
        
                console.log('Write DOMRIA just authors...');
                await realtors.writeJustAuthorAds('DOMRIA');
        
            } catch (error: any) {
                console.error('DOMRIA -> writeRealtorsAndJustAuthors || Error while writing realtors and just authors: ', error.response?.data || error.message);
                return true;
            }
        }
    }

    return new DOMRia();
}
