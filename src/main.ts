// AI Assistant
// Developed by Yaroslav Volkivskyi (TheLaidSon)

// Actual v0.9

// Main File
import init from "./base/init";
import * as schedule from 'node-schedule';
import OLX from "./base/parsers/olx";
import DOMRia from "./base/parsers/domria";

async function main() {
  const redis = await init(),
    olx = OLX(redis),
    dom = DOMRia(redis);

  let isRunning = false;

  async function Job() {
    if (isRunning) {
      console.log('Previous job still running, skipping...');
      return;
    }
  
    isRunning = true;
    try {
      console.log('Start Parser Job...');
      let executeOLX = true,
        executeDOM = true;

      while (executeDOM || executeOLX) {
        let offset = await redis.get('olx_offset') || '0',
          dom_offset = await redis.get('dom_offset') || '0';

        const _offset = parseInt(offset),
          _dom_offset = dom_offset.toString();

        if (executeOLX) {
          console.log(`${dom_offset}th - Start OLX Parsing...`);
          executeOLX = await olx.getRealEstateAds(_offset, 50);
          console.log('OLX Parsing Finished.');
          await redis.set('olx_offset')(String(_offset + 50));
        }

        if (executeDOM) {
          console.log(`${dom_offset}th - Start DOM Parsing...`);
          executeDOM = await dom.getItemsList(_dom_offset);
          console.log('DOM Parsing Finished.');
          await redis.set('dom_offset')(String(parseInt(_dom_offset) + 1));
        }
      }
    } catch (error) {
      console.error('Error in scheduled job:', error);
    } finally {
      console.log('Start Parsing Realtors OLX...')
      await olx.writeRealtorsAndJustAuthors();
      console.log('Parsing Realtors OLX Finished.');

      console.log('Start Parsing Realtors DOM...');
      await dom.writeRealtorsAndJustAuthors();
      console.log('Parsing Realtors DOM Finished.');

      await olx.clearSkippedCategories();
      await dom.clearSkipedCategories();

      await redis.set('olx_offset')('0');
      await redis.set('dom_offset')('0');
      isRunning = false;
    }
  }

  schedule.scheduleJob('*/1 * * * *', async () => {
    await Job();
  });
}

main();