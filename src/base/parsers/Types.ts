export interface OfferParseType {
    ad_id: number,
    title: string,
    source: string,
    price: number,
    currency: string,
    type: string,
    action: string,
    residential_complex: string | null,
    city_id: number | null,
    district_id: number | null,
    region_id: number | null,
    street: null,
    house_number: null,
    floors: string | null,
    floor: string | null,
    total_area: string | null,
    rooms: string | null,
    map_position: string,
    landmark: null,
    ad_link: string,
    description: string,
    main_photo: string | null,
    photos: string | null,
    author_id: number,
    author_link: string,
    e_oselya: string | null,
    refresh_time: string
}

//url, id_user, platform, ads_count

export interface RealtorType {
    url: string;
    user_id: number;
    name: string | null;
    platform: string;
    phone: string | null;
    ads_count: number;
}