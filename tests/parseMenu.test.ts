import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { parseMenuFallback, parsedMenuSchema, resolveEatTime } from "../src/planner/parseMenu.ts";

const zone = "Africa/Lagos";
const now = DateTime.fromISO("2026-12-25T09:00", { zone });

describe("fallback menu parser", () => {
  it.each([
    ["jollof for 30, chicken, moi moi. eat at 7", ["jollof_rice", "chicken_nigerian", "moi_moi"], "19:00", null],
    ["turkey 14lb, roast potatoes, gravy, sprouts, eat at 3pm", ["roast_turkey", "roast_potatoes", "gravy", "brussels_sprouts"], "15:00", null],
    ["fried rice and dodo by 19:00", ["fried_rice", "dodo"], "19:00", null],
    ["Party jollof rice and fried plantains. Dinner at 6:30 p.m.", ["jollof_rice", "dodo"], "18:30", null],
    ["frozen roast turkey (6 kg), mash and turkey gravy at 12", ["roast_turkey", "mashed_potatoes", "gravy"], "12:00", null],
    ["nigerian turkey and nigerian salad at 8 PM", ["turkey_nigerian", "nigerian_salad"], "20:00", null],
    ["egusi soup, goat pepper soup and chapman, eat at 8", ["egusi_soup", "pepper_soup_goat", "chapman"], "20:00", null],
    ["Moin-moin for 12 with coleslaw, 18:45", ["moi_moi", "coleslaw"], "18:45", null],
    ["beef stew and puff-puff by 3", ["beef_stew", "puff_puff"], "15:00", null],
    ["roast chicken 2.5 kg and zobo at 1pm", ["roast_chicken", "zobo"], "13:00", null],
    ["jollof rice for 10, chicken, dodo, coleslaw, eat in 3 hours", ["jollof_rice", "chicken_nigerian", "dodo", "coleslaw"], "12:00", null],
    ["roasties & Brussels sprouts. Ready by 16:00 tomorrow", ["roast_potatoes", "brussels_sprouts"], "16:00", null],
    ["for 12 guests: hen (already marinated); mashed potatoes. Eat at 6 am", ["chicken_nigerian", "mashed_potatoes"], "06:00", null],
    ["8 servings of fried rice, zobo drink, eat at 12am", ["fried_rice", "zobo"], "00:00", 8],
    ["Salad, beef stew, dodo and moi moi for Christmas", ["nigerian_salad", "beef_stew", "dodo", "moi_moi"], null, null],
  ] as const)("parses %s", (input, dishes, clock, servings) => {
    const menu = parseMenuFallback(input, now);
    expect(parsedMenuSchema.safeParse(menu).success).toBe(true);
    expect(menu.items.map(({ dishKey }) => dishKey)).toEqual(dishes);
    expect(menu.items[0]?.servings).toBe(servings);
    expect(menu.eatTime && resolveEatTime(menu.eatTime, now, zone).toFormat("HH:mm")).toBe(clock);
  });

  it("keeps weights, party size, and dates separate from dish servings", () => {
    const menu = parseMenuFallback("for 12 guests: frozen roast turkey (6 kg) and dodo, eat at 7 tomorrow", now);
    expect(menu.defaultServings).toBe(12);
    expect(menu.items[0]).toMatchObject({ notes: "6 kg, frozen", servings: null });
    expect(resolveEatTime(menu.eatTime!, now, zone).toISODate()).toBe("2026-12-26");
  });

  it("uses a lone bare count for the whole party and lets individual counts override it", () => {
    const party = parseMenuFallback("jollof for 30, chicken, moi moi, dodo. eat at 7", now);
    expect(party.defaultServings).toBe(30);
    expect(party.items.map(({ servings }) => servings)).toEqual([null, null, null, null]);
    const explicit = parseMenuFallback("for 30 guests: jollof, chicken for 14, moi moi, dodo x 20. eat at 7", now);
    expect(explicit.defaultServings).toBe(30);
    expect(explicit.items.map(({ servings }) => servings)).toEqual([null, 14, null, 20]);
    const individual = parseMenuFallback("jollof for 30, chicken for 14, dodo. eat at 7", now);
    expect(individual.defaultServings).toBeNull();
    expect(individual.items.map(({ servings }) => servings)).toEqual([30, 14, null]);
  });

  it("rejects invalid times and resolves a relative time across midnight", () => {
    expect(parseMenuFallback("jollof at 25:00", now).eatTime).toBeNull();
    const late = now.set({ hour: 23 });
    const menu = parseMenuFallback("jollof, eat in 90 minutes", late);
    expect(resolveEatTime(menu.eatTime!, late, zone).toISO()).toBe("2026-12-26T00:30:00.000+01:00");
  });
});
