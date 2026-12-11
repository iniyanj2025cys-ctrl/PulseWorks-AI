import axios from "axios";

const api = axios.create({
    baseURL: "https://pulseworks-ai-finalproject.onrender.com",
});

export default api;