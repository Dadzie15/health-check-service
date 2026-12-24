import "dotenv/config";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 4000);

createApp().listen(port, (error) => {
  if (error) throw error;
  console.log(`Health check service is running on http://localhost:${port}`);
});
