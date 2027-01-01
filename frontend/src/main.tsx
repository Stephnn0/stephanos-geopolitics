import "@fontsource-variable/nunito/wght.css";
import "./styles.css";
import "./history.css";
import "./globe.css";
import "./pages.css";
import "./country.css";
import "./country/power/power.css";
import "./country/resources/resources.css";
import "./country/pictures.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";

const client = new QueryClient({
  // The API is on this computer. Without "always", queries would pause whenever Wi-Fi is off,
  // which is exactly when the stored data should still show.
  defaultOptions: {
    queries: { networkMode: "always", staleTime: 60_000, retry: 1 },
    mutations: { networkMode: "always" },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
