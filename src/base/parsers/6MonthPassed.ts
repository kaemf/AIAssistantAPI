export default function is6MonthPassed(created_time: string | number | Date): boolean{
    const createdDate = new Date(created_time);
    const now = new Date();
    
    const threeMonthsLater = new Date(createdDate);
    threeMonthsLater.setMonth(createdDate.getMonth() + 6);

    return now >= threeMonthsLater
};