/** Dusk over a lake. The page is the colour of deep water, the lights are the only bright thing. */
export const NIGHT = "#071420";
export const FOAM = "#F3EDE2";
export const EMBER = "#FFB45E";

export const LIGHTS = {
  ember: { name: "Ember", from: "#FFC65A", to: "#FF5F45" },
  ice: { name: "Ice", from: "#C4F0FF", to: "#3E9BFF" },
  fern: { name: "Fern", from: "#DCFF80", to: "#12C993" },
  rose: { name: "Rose", from: "#FFB3CB", to: "#FF3470" },
} as const;
export type LightName = keyof typeof LIGHTS;
