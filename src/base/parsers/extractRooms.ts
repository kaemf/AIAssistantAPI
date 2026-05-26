export default function extractRooms(text: string | number): number | null {
    const match = text ? (text).toString().match(/\d+/) : null;
        
    return match ? parseInt(match[0], 10) : null;
}