import axios from 'axios';
import { PUBLIC_SERVER_ENDPOINT } from '@env';

const baseAxios = axios.create({
  baseURL: PUBLIC_SERVER_ENDPOINT,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true
});


export default baseAxios;