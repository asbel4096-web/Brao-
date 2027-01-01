import models from "../../contracts/car_models.json";

/** Makers and models with their names in both languages; the server and the app have the same list. */
export interface CarModels { names: string[]; models: { id: string; names: string[] }[] }
export const CAR_MODELS: Record<string, CarModels> = models;
