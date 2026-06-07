// firebase.js
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: "AIzaSyCTD99kfJlTqkTG9T7QyntIYjYIZhhS3Ck",
  authDomain: "sld-electrical.firebaseapp.com",
  projectId: "sld-electrical",
  storageBucket: "sld-electrical.firebasestorage.app",
  messagingSenderId: "898110662916",
  appId: "1:898110662916:web:5ca8689ac5e6f0a6a44851",
  measurementId: "G-XZR90WWPXY"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;