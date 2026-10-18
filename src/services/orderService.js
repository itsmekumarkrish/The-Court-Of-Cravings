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

export function playChime() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(659.25, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);

    gain.gain.setValueAtTime(0.01, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0.25, ctx.currentTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Autoplay restrictions
  }
}

// Speaker voice announcement: "New order received"
export function speakNewOrder(text = 'New order received') {
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel(); // clear previous speech queue
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0; // natural speech pace
      utterance.pitch = 1.05; // friendly, audible pitch
      utterance.volume = 1.0; // full speaker volume
      utterance.lang = 'en-US';
      window.speechSynthesis.speak(utterance);
    }
  } catch (err) {
    console.warn('Speech synthesis unavailable', err);
  }
}

// Chime + Speaker Voice Alert
export function playNewOrderAlert(orderToken = null) {
  playChime();
  setTimeout(() => {
    const phrase = orderToken 
      ? `New order received. Token number ${orderToken}.` 
      : 'New order received.';
    speakNewOrder(phrase);
  }, 450);
}
