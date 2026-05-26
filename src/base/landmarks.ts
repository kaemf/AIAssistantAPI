import fetch from "node-fetch";
import { point } from '@turf/helpers';
import booleanPointInPolygon from '@turf/boolean-point-in-polygon';
import { readFile } from "fs/promises";

const geoJsonFilePath = './src/json/kiev.geojson',
  OVERPASS_URL = "http://overpass-api.de/api/interpreter";

export default async function getLandMarks(targetDistrict: string) {
  try {
    const Kyiv = {
      radius: 200000, // 200 км
      centerLat: 50.4501,
      centerLon: 30.5234
    },
      url = `https://overpass-api.de/api/interpreter?data=[out:json];(node["amenity"](around:${Kyiv.radius},${Kyiv.centerLat},${Kyiv.centerLon}););out;`,
      response = await fetch(url),
      data: any = await response.json();

    if (!data.elements) {
      console.error("Ошибка: нет данных");
      return;
    }

    const geoJsonData = JSON.parse(await readFile(geoJsonFilePath, 'utf-8'));

    const places = data.elements
      .filter((el: any) => el.tags?.name)
      .map((el: any) => ({
        name: el.tags.name,
        lat: el.lat,
        lon: el.lon,
        type: el.tags.amenity
      }));

    const districtResults = places.filter((place: any) => {
      const pt = point([place.lon, place.lat]),

      district = geoJsonData.features.find((feature: any) => {
        return feature.properties.NAME === targetDistrict && booleanPointInPolygon(pt, feature.geometry);
      });

      return district !== undefined;
    }).map((place: any) => ({
      ...place,
      district: targetDistrict
    }));

    console.log(districtResults);
    return districtResults;
  } catch (error) {
    console.error("Error getting landmarks:", error);
  }
}

export async function getDistrictByCoordinates(lat: number, lon: number): Promise<string> {
  try {
    const geoJsonData = JSON.parse(await readFile(geoJsonFilePath, "utf-8")),

    pt = point([lon, lat]),

    district = geoJsonData.features.find((feature: any) =>
      booleanPointInPolygon(pt, feature.geometry)
    );

    return district ? district.properties.NAME : "Не найден";
  } catch (error) {
    console.error("Ошибка при определении района:", error);
    return "Ошибка";
  }
}

export async function getStreets(targetCity: string, targetDistrict: string, searchField?: string) {
  try {
    const geoJsonData = JSON.parse(await readFile(geoJsonFilePath, 'utf-8')),

    districtFeature = geoJsonData.features.find((feature: any) => feature.properties.NAME === targetDistrict || feature.properties.NAME_RU === targetDistrict || feature.properties.NAME_EN === targetDistrict);
    if (!districtFeature) {
      console.error(`District "${targetDistrict}" not found!`);
      return [];
    }

    const query = `
        [out:json];
        area[name="${targetCity}"]->.searchArea;
        (
          node["addr:street"]["addr:housenumber"](area.searchArea);
          way["addr:street"]["addr:housenumber"](area.searchArea);
        );
        out center;
      `,
      response = await fetch(OVERPASS_URL, { method: "POST", body: `data=${query}` }),
      data: any = await response.json();

    if (!data.elements) {
      console.error("Error: no data");
      return [];
    }

    const houses = data.elements
      .filter((el: any) => el.tags?.["addr:street"] && el.tags?.["addr:housenumber"])
      .map((el: any) => ({
        street: el.tags["addr:street"],
        number: el.tags["addr:housenumber"],
        lat: el.lat || el.center?.lat,
        lon: el.lon || el.center?.lon
      }))
      .filter((house: any) => house.lat && house.lon)
      .filter((house: any) => {
        const pt = [house.lon, house.lat];
        return booleanPointInPolygon(pt, districtFeature.geometry);
      }),

    filteredHouses = searchField?.trim() ? houses.filter((house: any) => {
      const address = `${house.street}, ${house.number}`.toLowerCase();
      const searchRegex = new RegExp([...searchField.toLowerCase()].join(".*"), "i");
      return searchRegex.test(address);
    }) : houses;

    console.log(`District "${targetDistrict}": found ${filteredHouses.length} houses ${searchField?.trim() ? `/w filter: "${searchField}"` : "/wout filter"}`);
    console.log(filteredHouses);
    return filteredHouses;
  } catch (error) {
    console.error("Error getting streets:", error);
    return [];
  }
}