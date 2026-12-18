export type Role = 'ADMIN' | 'CLIENT';

export interface User {
  id: string;
  email: string;
  role: Role;
  name: string;
  phone: string | null;
  avatarKey: string | null;
  mustChangePassword: boolean;
  isActive: boolean;
}

export interface AuthResponse { user: User }
export interface OkResponse { ok: true }

export interface Dog {
  id: string;
  ownerId: string;
  name: string;
  breed: string | null;
  birthDate: string | null;
  weightKg: number | null;
  avatarKey: string | null;
  behaviorIssues: string | null;
  tagsJson: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Survey { answers: Record<string, string>; completedAt: string | null }
export interface SurveyResponse { survey: Survey | null }

export type SlotType = 'INDIVIDUAL' | 'GROUP' | 'WALK';
export type SlotStatus = 'OPEN' | 'CLOSED';
export interface SlotParticipant {
  clientId: string;
  status: AppointmentStatus;
}
export interface Slot {
  id: string;
  adminId: string;
  type: SlotType;
  startAt: string;
  endAt: string;
  capacity: number;
  status: SlotStatus;
  bookedCount?: number;
  available?: number;
  mineStatus?: AppointmentStatus | null;
  participants?: SlotParticipant[];
}

export type AppointmentStatus = 'REQUESTED' | 'CONFIRMED' | 'REJECTED' | 'CANCELLED' | 'COMPLETED' | 'WITHDRAWN';
export type PaymentStatus = 'PAID' | 'UNPAID' | 'CANCELLED';
export interface Appointment {
  id: string;
  slotId: string | null;
  clientId: string;
  dogId: string | null;
  adminId: string | null;
  type: SlotType | 'OTHER';
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  paymentStatus: PaymentStatus;
  createdAt: string;
}

export interface Task {
  id: string;
  description: string;
  isDone: boolean;
  doneAt: string | null;
}

export interface Note {
  id: string;
  appointmentId: string | null;
  dogId: string | null;
  adminId: string | null;
  summary: string | null;
  recommendations: string | null;
  visibleToClient: boolean;
  createdAt: string;
  tasks: Task[];
}

export interface DogMedia {
  id: string;
  dogId: string;
  storageKey: string;
  mimeType: string;
  caption: string | null;
  url: string;
}

export type BlogPostStatus = 'DRAFT' | 'PUBLISHED';

export interface BlogPost {
  id: string;
  authorId?: string;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string;
  coverImageKey: string | null;
  status: BlogPostStatus;
  publishedAt: string | null;
  fbPostId?: string | null;
  igPostId?: string | null;
  socialError?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MetaIntegration {
  enabled: boolean;
  pageId: string | null;
  instagramUserId: string | null;
  hasAccessToken: boolean;
  tokenTail: string | null;
}

export interface ClientSummary { id: string; name: string; email: string; phone: string | null; isActive: boolean }
