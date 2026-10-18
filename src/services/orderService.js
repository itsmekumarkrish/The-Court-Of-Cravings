// orderService.js - Order management for The Court Of Cravings (Diyanvi Hotel Branch)

const STORAGE_KEY = 'court_of_cravings_orders_v3';
const CHANNEL_NAME = 'court_of_cravings_channel_v3';

const INITIAL_ORDERS = [
  {
    id: '101',
    restaurantId: 'court-diyanvi',
    status: 'new', // 'new' | 'preparing' | 'ready' | 'completed'
    createdAt: new Date(Date.now() - 4 * 60 * 1000).toISOString(),
    notes: '',
    items: [
      { id: 'mg-3', name: 'Corn Cheese Maggi', price: 89, quantity: 2 },
      { id: 'tc-1', name: 'Tea', price: 15, quantity: 2 },
      { id: 'fr-3', name: 'Loaded Cheese Fries', price: 99, quantity: 1 }
    ],
    totalAmount: 307
  },
  {
    id: '102',
    restaurantId: 'court-diyanvi',
    status: 'preparing',
    createdAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    notes: '',
    items: [
      { id: 'bg-1', name: 'Aloo Tikki Burgers', price: 89, quantity: 1 },
      { id: 'mj-1', name: 'Virgin Mojito', price: 69, quantity: 1 }
    ],
    totalAmount: 158
  }
];

import { rtdb } from './firebaseConfig';
import { ref, onValue, set } from 'firebase/database';

let channel = null;
try {
  if (typeof window !== 'undefined' && window.BroadcastChannel) {
    channel = new BroadcastChannel(CHANNEL_NAME);
  }
} catch {
  // Fallback
}

export function getAllOrders() {
  if (typeof window === 'undefined') return INITIAL_ORDERS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_ORDERS));
      return INITIAL_ORDERS;
    }
    return JSON.parse(raw);
  } catch (err) {
    console.error('Failed to load orders', err);
    return INITIAL_ORDERS;
  }
}

export function saveOrders(orders) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    if (channel) {
      channel.postMessage({ type: 'ORDERS_UPDATED', timestamp: Date.now() });
    }
    // Push real-time cloud update to Firebase
    try {
      const ordersRef = ref(rtdb, 'orders');
      set(ordersRef, orders).catch(err => {
        console.warn('Cloud DB sync note:', err.message);
      });
    } catch (fbErr) {
      console.warn('Firebase write note:', fbErr);
    }
  } catch (err) {
    console.error('Failed to save orders', err);
  }
}

export function placeOrder({ restaurantId = 'court-diyanvi', items, totalAmount, notes = '' }) {
  const currentOrders = getAllOrders();
  const nextToken = Math.floor(100 + Math.random() * 900);
  const newOrder = {
    id: `${nextToken}`,
    restaurantId,
    status: 'new',
    createdAt: new Date().toISOString(),
    notes: notes.trim(),
    items,
    totalAmount
  };

  const updated = [newOrder, ...currentOrders];
  saveOrders(updated);
  playChime();
  return newOrder;
}

export function updateOrderStatus(orderId, newStatus) {
  const currentOrders = getAllOrders();
  const updated = currentOrders.map(order => {
    if (order.id === orderId) {
      return { ...order, status: newStatus };
    }
    return order;
  });
  saveOrders(updated);
}

export function removeOrderFromKitchen(orderId) {
  const currentOrders = getAllOrders();
  const updated = currentOrders.map(order => {
    if (order.id === orderId) {
      return { ...order, dismissedFromKitchen: true };
    }
    return order;
  });
  saveOrders(updated);
}

export function clearCompletedKitchenOrders(restaurantId = 'court-diyanvi') {
  const currentOrders = getAllOrders();
  const updated = currentOrders.map(order => {
    if (order.restaurantId === restaurantId && order.status === 'completed') {
      return { ...order, dismissedFromKitchen: true };
    }
    return order;
  });
  saveOrders(updated);
}

export function deleteOrder(orderId) {
  const currentOrders = getAllOrders();
  const filtered = currentOrders.filter(order => order.id !== orderId);
  saveOrders(filtered);
}

export function clearOrdersForRestaurant(restaurantId) {
  const currentOrders = getAllOrders();
  const filtered = currentOrders.filter(o => o.restaurantId !== restaurantId);
  saveOrders(filtered);
}

export function subscribeToOrders(callback) {
  const handleUpdate = () => {
    callback(getAllOrders());
  };

  if (channel) {
    channel.onmessage = handleUpdate;
  }

  const handleStorage = (e) => {
    if (e.key === STORAGE_KEY) {
      handleUpdate();
    }
  };
  window.addEventListener('storage', handleStorage);

  // Real-time Cloud listener from Firebase
  let unsubscribeFirebase = null;
  try {
    const ordersRef = ref(rtdb, 'orders');
    unsubscribeFirebase = onValue(ordersRef, (snapshot) => {
      const val = snapshot.val();
      if (val) {
        const orderList = Array.isArray(val) ? val : Object.values(val);
        if (orderList.length > 0) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(orderList));
          callback(orderList);
        }
      } else {
        // Realtime Database is freshly initialized/null; seed with initial orders
        const current = getAllOrders();
        if (current && current.length > 0) {
          set(ordersRef, current).catch(err => console.warn('Firebase seed error:', err));
        }
      }
    }, (err) => {
      console.warn('Realtime cloud listener note:', err.message);
    });
  } catch (fbErr) {
    console.warn('Firebase subscribe note:', fbErr);
  }

  return () => {
    if (channel) {
      channel.onmessage = null;
    }
    window.removeEventListener('storage', handleStorage);
    if (typeof unsubscribeFirebase === 'function') {
      unsubscribeFirebase();
    }
  };
}

// Web Audio Context Management & Autoplay Resumption
let sharedAudioCtx = null;

export function getAudioContext() {
  try {
    if (typeof window === 'undefined') return null;
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtxClass) return null;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtxClass();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

export function unlockAudio() {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  }
}

// Global user interaction listener to unlock audio automatically on mobile & desktop
if (typeof window !== 'undefined') {
  const unlockEvents = ['click', 'touchstart', 'keydown'];
  const handleFirstInteraction = () => {
    unlockAudio();
    unlockEvents.forEach(evt => window.removeEventListener(evt, handleFirstInteraction));
  };
  unlockEvents.forEach(evt => window.addEventListener(evt, handleFirstInteraction, { passive: true }));
}

// High-fidelity, crystal-clear 2-tone Restaurant POS Bell Chime
export function playChime() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;

    if (ctx.state === 'suspended') {
      ctx.resume().then(() => playChimeNotes(ctx)).catch(() => {});
    } else {
      playChimeNotes(ctx);
    }
  } catch (err) {
    console.warn('Audio chime note:', err);
  }
}

function playChimeNotes(ctx) {
  const now = ctx.currentTime;

  // Tone 1: High crisp bell (C6: 1046.5Hz + E6: 1318.5Hz)
  const osc1 = ctx.createOscillator();
  const osc1Harmonic = ctx.createOscillator();
  const gain1 = ctx.createGain();

  osc1.type = 'sine';
  osc1.frequency.setValueAtTime(1046.5, now);

  osc1Harmonic.type = 'triangle';
  osc1Harmonic.frequency.setValueAtTime(1318.5, now);

  gain1.gain.setValueAtTime(0, now);
  gain1.gain.linearRampToValueAtTime(0.7, now + 0.02);
  gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

  osc1.connect(gain1);
  osc1Harmonic.connect(gain1);
  gain1.connect(ctx.destination);

  osc1.start(now);
  osc1Harmonic.start(now);
  osc1.stop(now + 0.55);
  osc1Harmonic.stop(now + 0.55);

  // Tone 2: Warm second chime (G6: 1567.9Hz) at +0.20s
  const osc2 = ctx.createOscillator();
  const gain2 = ctx.createGain();

  osc2.type = 'sine';
  osc2.frequency.setValueAtTime(1567.9, now + 0.20);

  gain2.gain.setValueAtTime(0, now + 0.20);
  gain2.gain.linearRampToValueAtTime(0.85, now + 0.22);
  gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.85);

  osc2.connect(gain2);
  gain2.connect(ctx.destination);

  osc2.start(now + 0.20);
  osc2.stop(now + 0.85);
}

const VOICE_PREF_KEY = 'court_kitchen_voice_v1';

export const VOICE_OPTIONS = [
  { id: 'female-warm', label: '👩 Warm Female Voice' },
  { id: 'indian-accent', label: '🇮🇳 Indian Accent (en-IN)' },
  { id: 'male-friendly', label: '👨 Friendly Male Voice' },
  { id: 'chime-only', label: '🔔 Chime Only (No Voice)' }
];

export function getVoicePreference() {
  if (typeof window === 'undefined') return 'female-warm';
  try {
    return localStorage.getItem(VOICE_PREF_KEY) || 'female-warm';
  } catch {
    return 'female-warm';
  }
}

export function setVoicePreference(voiceId) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VOICE_PREF_KEY, voiceId);
  } catch {
    // Ignore storage issues
  }
}

// Pre-warm speech synthesis voices cache
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  } catch {
    // Ignore
  }
}

// Speaker voice announcement with multi-voice personality support
export function speakNewOrder(text = 'New order received', forcedVoiceId = null) {
  const chosenStyle = forcedVoiceId || getVoicePreference();
  if (chosenStyle === 'chime-only') return; // Chime only, no voice announcement

  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
      window.speechSynthesis.cancel();
      setTimeout(() => {
        const utterance = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices() || [];

        let selectedVoice = null;

        if (chosenStyle === 'indian-accent') {
          utterance.lang = 'en-IN';
          utterance.pitch = 1.02;
          utterance.rate = 0.95;
          // Look for en-IN or Indian voice profiles
          selectedVoice = voices.find(v => 
            v.lang === 'en-IN' || 
            v.name.toLowerCase().includes('india') || 
            v.name.toLowerCase().includes('veena') || 
            v.name.toLowerCase().includes('rishi') ||
            v.name.toLowerCase().includes('priya')
          );
        } else if (chosenStyle === 'male-friendly') {
          utterance.lang = 'en-US';
          utterance.pitch = 0.92;
          utterance.rate = 1.0;
          // Look for male voices
          selectedVoice = voices.find(v => 
            v.name.toLowerCase().includes('alex') || 
            v.name.toLowerCase().includes('daniel') || 
            v.name.toLowerCase().includes('male') || 
            v.name.toLowerCase().includes('david') || 
            v.name.toLowerCase().includes('george')
          );
        } else {
          // female-warm
          utterance.lang = 'en-US';
          utterance.pitch = 1.15;
          utterance.rate = 1.0;
          // Look for warm female voices
          selectedVoice = voices.find(v => 
            v.name.toLowerCase().includes('samantha') || 
            v.name.toLowerCase().includes('victoria') || 
            v.name.toLowerCase().includes('karen') || 
            v.name.toLowerCase().includes('female') || 
            v.name.toLowerCase().includes('natural') || 
            (v.lang.startsWith('en') && v.name.includes('Google'))
          );
        }

        // Fallback to any English voice
        if (!selectedVoice && voices.length > 0) {
          selectedVoice = voices.find(v => v.lang.startsWith('en')) || voices[0];
        }

        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }

        utterance.volume = 1.0;
        window.speechSynthesis.speak(utterance);
      }, 70);
    }
  } catch (err) {
    console.warn('Speech synthesis note:', err);
  }
}

// Chime + Speaker Voice Alert
export function playNewOrderAlert(orderToken = null, forcedVoiceId = null) {
  unlockAudio();
  playChime();
  setTimeout(() => {
    const phrase = orderToken 
      ? `New order received. Token number ${orderToken}.` 
      : 'New order received.';
    speakNewOrder(phrase, forcedVoiceId);
  }, 400);
}
