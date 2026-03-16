export interface SimulationConfig {
  windowCount: number;
  seatingCapacity: number;
  avgServingTime: number; // in ticks/minutes
  avgDiningTime: number; // in ticks/minutes
  arrivalRate: number; // students per minute
  simulationDuration: number; // total ticks
}

export interface Student {
  id: string;
  arrivalTime: number;
  status: 'queuing' | 'dining' | 'finished';
  windowIndex?: number;
  queueStartTime?: number;
  diningStartTime?: number;
  finishTime?: number;
}

export interface Window {
  id: number;
  queue: Student[];
  totalServed: number;
}

export interface Table {
  id: number;
  isOccupied: boolean;
  studentId?: string;
}

export interface SimulationState {
  currentTime: number;
  windows: Window[];
  tables: Table[];
  students: Student[];
  totalDiners: number;
  isPaused: boolean;
  isRunning: boolean;
}
