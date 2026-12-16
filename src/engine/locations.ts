type Location = { city: string; zone: string; callingCode: string };

export const knownCities: Record<string, Location> = {
  lagos: { city: "Lagos", zone: "Africa/Lagos", callingCode: "234" },
  abuja: { city: "Abuja", zone: "Africa/Lagos", callingCode: "234" },
  london: { city: "London", zone: "Europe/London", callingCode: "44" },
  accra: { city: "Accra", zone: "Africa/Accra", callingCode: "233" },
  nairobi: { city: "Nairobi", zone: "Africa/Nairobi", callingCode: "254" },
  dublin: { city: "Dublin", zone: "Europe/Dublin", callingCode: "353" },
  johannesburg: { city: "Johannesburg", zone: "Africa/Johannesburg", callingCode: "27" },
  "new york": { city: "New York", zone: "America/New_York", callingCode: "1" },
  chicago: { city: "Chicago", zone: "America/Chicago", callingCode: "1" },
  denver: { city: "Denver", zone: "America/Denver", callingCode: "1" },
  "los angeles": { city: "Los Angeles", zone: "America/Los_Angeles", callingCode: "1" },
  toronto: { city: "Toronto", zone: "America/Toronto", callingCode: "1" },
  sydney: { city: "Sydney", zone: "Australia/Sydney", callingCode: "61" },
  melbourne: { city: "Melbourne", zone: "Australia/Melbourne", callingCode: "61" },
  perth: { city: "Perth", zone: "Australia/Perth", callingCode: "61" },
};
