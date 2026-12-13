const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const { default: transformData, transformParams } = require("../dist/base/transformJSON");
const districtId = require("../dist/base/local/district").default;
const regionId = require("../dist/base/local/region").default;
const cityId = require("../dist/base/local/city").default;

describe("transformJSON", () => {
  it("maps property_type, type_operation, and indexed params", () => {
    const input = {
      property_type: { debug_value: "Apartment", key_value: "flat" },
      type_operation: "sale",
      params: [
        { rooms: { id_param: 1, key_value: "2" } },
        { floor: { id_param: 2, key_value: "5" } },
      ],
    };

    const result = transformData(input);

    assert.deepEqual(result, {
      property_type: { debug_value: "Apartment", key_value: "flat" },
      type_operation: "sale",
      params: {
        rooms: { id_param: 1, key_value: "2" },
        floor: { id_param: 2, key_value: "5" },
      },
    });
  });

  it("handles empty params list", () => {
    const input = {
      property_type: { debug_value: "House", key_value: "house" },
      type_operation: "rent",
      params: [],
    };

    assert.deepEqual(transformData(input).params, {});
  });

  it("indexes parameter definitions by key", () => {
    const indexed = transformParams([
      { key: "rooms", name: "Rooms" },
      { key: "area", name: "Area" },
    ]);

    assert.equal(indexed.rooms.name, "Rooms");
    assert.equal(indexed.area.name, "Area");
    assert.equal(Object.keys(indexed).length, 2);
  });
});

describe("location lookup maps", () => {
  it("contains all 10 Kyiv districts with unique positive numeric IDs", () => {
    const entries = Object.entries(districtId);
    assert.equal(entries.length, 10);
    assert.equal(districtId["Печерський"], 33);
    assert.equal(new Set(Object.values(districtId)).size, entries.length);
  });

  it("maps Ukrainian regions to unique positive IDs", () => {
    const entries = Object.entries(regionId);
    assert.ok(entries.length >= 22);
    assert.equal(regionId["Київська"], 9);
    assert.equal(regionId["Житомирська"], 5);
    assert.ok(Object.values(regionId).every((id) => Number.isInteger(id) && id > 0));
  });

  it("maps Ukrainian cities to positive integer IDs", () => {
    const values = Object.values(cityId);
    assert.ok(values.length > 100);
    assert.equal(cityId["Вінниця"], 19);
    assert.ok(values.every((id) => Number.isInteger(id) && id > 0));
  });
});
