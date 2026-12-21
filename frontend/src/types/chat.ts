export interface Message {
  id: string;
  from: string;
  text: string;
  timestamp: string;
  type?: 'user' | 'system';
}

export interface UserState {
  code: string | null;
  name: string;
  gender: string;
  partnerId: string | null;
  partnerName: string | null;
  partnerCode: string | null;
  partnerGender: string;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
}

export type CallState = 'idle' | 'calling' | 'ringing' | 'connecting' | 'connected';

export interface IncomingCallData {
  from: string;
  offer: RTCSessionDescriptionInit;
  video: boolean;
  name: string;
}

export interface RemoteMediaState {
  audioEnabled: boolean;
  videoEnabled: boolean;
}
