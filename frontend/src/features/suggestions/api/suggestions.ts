import { api } from "@/lib/api";

export interface Suggestions {
  meal: string;
  headline: string;
  weather: { celsius: number; feelsLike: number; sky: "sun" | "moon" | "cloud" | "fog" | "rain" | "snow" | "storm"; label: string; place: string } | null;
  examples: string[];
  dishes: {
    dishId: string;
    name: string;
    price: number;
    cuisine: string;
    restaurantId: string;
    restaurantName: string;
    etaMinutes: number;
  }[];
}

export const fetchSuggestions = () => api<Suggestions>("/suggestions");
