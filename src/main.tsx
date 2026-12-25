if (import.meta.env.VITE_API_VERSION === "1") void import("./legacy");
else void import("./app");
