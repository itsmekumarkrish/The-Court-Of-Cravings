// src/services/firebaseConfig.js
import { initializeApp } from "firebase/app";
import { getDatabase } from "firebase/database";

export const firebaseConfig = {
  apiKey: "AIzaSyASrenC_btL0TKBTHLXiEmwxNKAfPoz50s",
  authDomain: "court-of-cravings.firebaseapp.com",
  databaseURL: "https://court-of-cravings-default-rtdb.firebaseio.com",
  projectId: "court-of-cravings",
  storageBucket: "court-of-cravings.firebasestorage.app",
  messagingSenderId: "184522411039",
  appId: "1:184522411039:web:bbfe24af14e9152fca592a",
  measurementId: "G-K6V2LCJKHG"
};

// Initialize Firebase App
export const app = initializeApp(firebaseConfig);

// Initialize Realtime Database with explicit database URL
export const rtdb = getDatabase(app, "https://court-of-cravings-default-rtdb.firebaseio.com");

