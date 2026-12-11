import axios from "axios";

const api = axios.create({
    baseURL: "https://pulseworks-ai-final-iniya.onrender.com",
});

export default api;