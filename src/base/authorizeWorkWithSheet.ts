import { google } from "googleapis";
import dotenv from "dotenv";

dotenv.config();

export default async function authorizeWorkWithSheet(){
  const spreadsheetId = process.env.SPREED_SHEED_ID;
  
  console.log("Creating google auth instanse")
  const auth = new google.auth.GoogleAuth({
    keyFile: "credentials.json",
    scopes: "https://www.googleapis.com/auth/spreadsheets",
  });
  console.log("Done");

  console.log("Creating google apis client (client interpretered as any mode)...");
  const client = await auth.getClient();
  const sheets = google.sheets({ version: "v4", auth: client as any });
  console.log("Done");


  const sheetWrite = async (range: string, values: string[][]) => {
    const request = {
      spreadsheetId,
      range,
      valueInputOption: 'RAW',
      requestBody: {
        values,
      },
    };
  
    try {
      const response = await sheets.spreadsheets.values.update(request);
      console.log('Data writed or updated:', response.data);
    } catch (error) {
      console.error('authorizeWorkWithSheet -> sheetWrite. || Error while writing data:', error);
    }
  }

  const sheetGetCellValue = async (range: string) => {
    try {
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range,
      });
  
      const value = response.data.values ? response.data.values[0][0] : null;
  
      if (value) {
        console.log('Value of requested cell:', value);
        return value;
      } else {
        console.log('Requested cell is empty');
        return null;
      }
    } catch (error) {
      console.error('authorizeWorkWithSheet -> sheetGetCellValue. || Error while getting cell value:', error);
    }
  }


  return [sheetWrite, sheetGetCellValue] as const;
}