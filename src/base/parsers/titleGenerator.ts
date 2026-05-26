export default function titleGenerator(type: string, action: string, region_id: number, street?: string, house_number?: string) {
    
    const _type = {
        'apartment': 'квартири',
        'house': 'дому',
        'land': 'землі',
        'garage': 'гаража'
    } as { [key: string]: string },
    _action = {
        'sale': 'Продаж',
        'rent': 'Оренда'
    } as { [key: string]: string },
    _region = {
        9: "Київській області",
    } as { [key: number]: string };

    return `${_action[action]} ${_type[type]} в ${_region[region_id]}${street ? ` на ${street}${house_number ? `, ${house_number}` : ''}` : ''}`


}