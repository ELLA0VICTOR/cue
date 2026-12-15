import { hashHandle } from "../stats/users.ts";
import type { ContactIdentity, Service } from "./model.ts";

const uniqueZones: Record<string, string> = {
  "234": "Africa/Lagos", "44": "Europe/London", "233": "Africa/Accra",
  "254": "Africa/Nairobi", "27": "Africa/Johannesburg", "353": "Europe/Dublin",
};

export function contactIdentity(input: {
  handle: string;
  chatId: string;
  service: Service;
  salt: string;
  testerHashes: readonly string[];
  defaultTz: string;
  zoneOverride?: string;
}): ContactIdentity {
  const handleHash = hashHandle(input.salt, input.handle);
  const countryCode = input.handle.startsWith("+")
    ? parsePhoneNumberFromString(input.handle)?.countryCallingCode ?? null : null;
  const automatic = countryCode ? uniqueZones[countryCode] : undefined;
  return {
    handleHash, chatId: input.chatId, service: input.service, countryCode,
    tz: input.zoneOverride ?? automatic ?? input.defaultTz,
    zoneKnown: Boolean(input.zoneOverride ?? automatic),
    clock: countryCode === "1" ? "12h" : "24h",
    isTester: input.testerHashes.includes(handleHash),
  };
}
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
