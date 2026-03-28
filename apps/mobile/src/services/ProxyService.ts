import BackgroundActions from 'react-native-background-actions';
import io, { Socket } from 'socket.io-client';
import { fetch } from 'react-native-fetch-api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GatewayToNodeMessage } from '@nodeaura/shared';
import NetInfo from '@react-native-community/netinfo';
import DeviceInfo from 'react-native-device-info';

const GATEWAY_URL = 'wss://gateway.nodeaura.io';

class ProxyService {
  private socket: Socket | null = null;
  private bytesUsedToday = 0;
  private isRunning = false;
  private pendingRequests = new Map<string, (response: any) => void>();

  async start() {
    const options = {
      taskName: 'NodeAuraProxy',
      taskTitle: 'NodeAura is running',
      taskDesc: 'Earning $AURA in the background',
      taskIcon: { name: 'ic_launcher', type: 'mipmap' },
      color: '#6366f1',
      linkingURI: 'nodeaura://home',
      parameters: { delay: 1000 },
    };

    await BackgroundActions.start(this.backgroundTask, options);
  }

  async stop() {
    await BackgroundActions.stop();
    this.socket?.disconnect();
    this.isRunning = false;
  }

  private backgroundTask = async (taskData: any) => {
    this.isRunning = true;
    await this.connectToGateway();

    // Heartbeat every 15 seconds
    const heartbeatInterval = setInterval(async () => {
      if (!this.socket?.connected) {
        await this.connectToGateway();
        return;
      }

      const netInfo = await NetInfo.fetch();
      const isCharging = await DeviceInfo.isBatteryCharging();
      const batteryLevel = await DeviceInfo.getBatteryLevel();

      // Auto-pause if battery too low
      if (batteryLevel < 0.20) {
        this.socket.emit('PAUSE', { type: 'PAUSE', reason: 'battery' });
        return;
      }

      const wifiOnly = await AsyncStorage.getItem('wifiOnly') !== 'false';
      if (wifiOnly && netInfo.type !== 'wifi') {
        this.socket.emit('PAUSE', { type: 'PAUSE', reason: 'wifi_lost' });
        return;
      }

      this.socket.emit('HEARTBEAT', {
        type: 'HEARTBEAT',
        bytesUsedToday: this.bytesUsedToday,
        isCharging,
        wifiConnected: netInfo.type === 'wifi',
      });
    }, 15_000);

    // Keep alive until stopped
    while (BackgroundActions.isRunning()) {
      await new Promise(r => setTimeout(r, 1000));
    }
    clearInterval(heartbeatInterval);
  };

  private async connectToGateway() {
    const nodeId = await AsyncStorage.getItem('nodeId');
    const walletAddress = await AsyncStorage.getItem('walletAddress');
    const wifiOnly = await AsyncStorage.getItem('wifiOnly') !== 'false';
    const dailyCapMb = parseInt(await AsyncStorage.getItem('dailyCapMb') || '500');

    this.socket = io(GATEWAY_URL, {
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 5000,
    });

    this.socket.on('connect', () => {
      this.socket!.emit('REGISTER', {
        type: 'REGISTER',
        nodeId,
        walletAddress,
        wifiOnly,
        dailyCapBytes: dailyCapMb * 1024 * 1024,
      });
    });

    this.socket.on('PROXY_REQUEST', this.handleProxyRequest.bind(this));
    this.socket.on('HEARTBEAT_ACK', () => {});
    this.socket.on('DISCONNECT', (msg: any) => {
      console.log('Gateway disconnected:', msg.reason);
    });
  }

  private async handleProxyRequest(msg: GatewayToNodeMessage & { type: 'PROXY_REQUEST' }) {
    try {
      const response = await fetch(msg.url, {
        method: msg.method || 'GET',
        headers: msg.headers || {},
        body: msg.body,
      });

      const body = await response.text();
      const bytes = new TextEncoder().encode(body).length;
      this.bytesUsedToday += bytes;

      // Update today's usage in storage
      await AsyncStorage.setItem('bytesUsedToday', this.bytesUsedToday.toString());

      this.socket?.emit('PROXY_RESPONSE', {
        type: 'PROXY_RESPONSE',
        requestId: msg.requestId,
        status: response.status,
        headers: Object.fromEntries(response.headers.entries()),
        body,
        bytesUsed: bytes,
      });
    } catch (err: any) {
      this.socket?.emit('PROXY_ERROR', {
        type: 'PROXY_ERROR',
        requestId: msg.requestId,
        error: err.message,
      });
    }
  }

  getBytesUsedToday() { return this.bytesUsedToday; }
  isActive() { return this.isRunning && this.socket?.connected; }
}

export const proxyService = new ProxyService();
