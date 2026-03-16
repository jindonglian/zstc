/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Play, 
  Pause, 
  RotateCcw, 
  Settings, 
  Users, 
  Clock, 
  LayoutGrid, 
  ChevronRight,
  TrendingUp,
  Info
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { SimulationConfig, SimulationState, Student, Window, Table } from './types';

const DEFAULT_CONFIG: SimulationConfig = {
  windowCount: 8,
  seatingCapacity: 100,
  avgServingTime: 2,
  avgDiningTime: 15,
  arrivalRate: 5,
  simulationDuration: 120,
};

export default function App() {
  const [config, setConfig] = useState<SimulationConfig>(DEFAULT_CONFIG);
  const [state, setState] = useState<SimulationState>({
    currentTime: 0,
    windows: Array.from({ length: DEFAULT_CONFIG.windowCount }, (_, i) => ({ id: i, queue: [], totalServed: 0 })),
    tables: Array.from({ length: DEFAULT_CONFIG.seatingCapacity }, (_, i) => ({ id: i, isOccupied: false })),
    students: [],
    totalDiners: 0,
    isPaused: false,
    isRunning: false,
  });

  const [showConfig, setShowConfig] = useState(true);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const startSimulation = () => {
    setState({
      currentTime: 0,
      windows: Array.from({ length: config.windowCount }, (_, i) => ({ id: i, queue: [], totalServed: 0 })),
      tables: Array.from({ length: config.seatingCapacity }, (_, i) => ({ id: i, isOccupied: false })),
      students: [],
      totalDiners: 0,
      isPaused: false,
      isRunning: true,
    });
    setShowConfig(false);
  };

  const resetSimulation = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setState(prev => ({ ...prev, isRunning: false, isPaused: false, currentTime: 0 }));
    setShowConfig(true);
  };

  const togglePause = () => {
    setState(prev => ({ ...prev, isPaused: !prev.isPaused }));
  };

  useEffect(() => {
    if (state.isRunning && !state.isPaused && state.currentTime < config.simulationDuration) {
      timerRef.current = setInterval(() => {
        tick();
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [state.isRunning, state.isPaused, state.currentTime]);

  const tick = () => {
    setState(prev => {
      const nextTime = prev.currentTime + 1;
      if (nextTime > config.simulationDuration) return { ...prev, isRunning: false };

      // 1. Generate new students
      const newStudentsCount = Math.floor(Math.random() * (config.arrivalRate * 2));
      const newStudents: Student[] = Array.from({ length: newStudentsCount }, (_, i) => ({
        id: `s-${nextTime}-${i}-${Math.random().toString(36).substr(2, 9)}`,
        arrivalTime: nextTime,
        status: 'queuing',
      }));

      let updatedWindows = [...prev.windows.map(w => ({ ...w, queue: [...w.queue] }))];
      let updatedTables = [...prev.tables.map(t => ({ ...t }))];
      let updatedStudents = [...prev.students, ...newStudents];

      // 2. Assign new students to windows (shortest queue)
      newStudents.forEach(student => {
        let shortestQueueIndex = 0;
        let minQueueLength = updatedWindows[0].queue.length;

        updatedWindows.forEach((w, idx) => {
          if (w.queue.length < minQueueLength) {
            minQueueLength = w.queue.length;
            shortestQueueIndex = idx;
          }
        });

        const studentInQueue = { ...student, windowIndex: shortestQueueIndex, queueStartTime: nextTime };
        updatedWindows[shortestQueueIndex].queue.push(studentInQueue);
        
        // Update student in main list
        const idx = updatedStudents.findIndex(s => s.id === student.id);
        updatedStudents[idx] = studentInQueue;
      });

      // 3. Process window queues (serving)
      updatedWindows = updatedWindows.map(window => {
        const newQueue = [...window.queue];
        if (newQueue.length > 0) {
          // Check if the first person has been served long enough
          // For simplicity, we serve 1 person per avgServingTime ticks
          if (nextTime % config.avgServingTime === 0) {
            const servedStudent = newQueue.shift()!;
            
            // Student moves to dining if a table is available
            const freeTableIndex = updatedTables.findIndex(t => !t.isOccupied);
            if (freeTableIndex !== -1) {
              updatedTables[freeTableIndex] = { ...updatedTables[freeTableIndex], isOccupied: true, studentId: servedStudent.id };
              
              const sIdx = updatedStudents.findIndex(s => s.id === servedStudent.id);
              updatedStudents[sIdx] = { 
                ...servedStudent, 
                status: 'dining', 
                diningStartTime: nextTime 
              };
            } else {
              // No tables? In a real simulation they might wait, but here we'll just say they "leave" or wait in a virtual area
              // For this model, let's assume they wait at the window or we just mark them as finished if no tables
              const sIdx = updatedStudents.findIndex(s => s.id === servedStudent.id);
              updatedStudents[sIdx] = { ...servedStudent, status: 'finished', finishTime: nextTime };
            }
            return { ...window, queue: newQueue, totalServed: window.totalServed + 1 };
          }
        }
        return { ...window, queue: newQueue };
      });

      // 4. Process dining area (leaving)
      updatedTables = updatedTables.map(table => {
        if (table.isOccupied && table.studentId) {
          const student = updatedStudents.find(s => s.id === table.studentId);
          if (student && student.diningStartTime && (nextTime - student.diningStartTime) >= config.avgDiningTime) {
            const sIdx = updatedStudents.findIndex(s => s.id === student.id);
            updatedStudents[sIdx] = { ...student, status: 'finished', finishTime: nextTime };
            return { ...table, isOccupied: false, studentId: undefined };
          }
        }
        return table;
      });

      return {
        ...prev,
        currentTime: nextTime,
        windows: updatedWindows,
        tables: updatedTables,
        students: updatedStudents,
        totalDiners: updatedStudents.filter(s => s.status === 'dining' || s.status === 'queuing').length,
      };
    });
  };

  const stats = useMemo(() => {
    const activeStudents = state.students.filter(s => s.status !== 'finished');
    const queuing = activeStudents.filter(s => s.status === 'queuing').length;
    const dining = activeStudents.filter(s => s.status === 'dining').length;
    const finished = state.students.filter(s => s.status === 'finished').length;
    const occupancy = (dining / config.seatingCapacity) * 100;
    
    return { queuing, dining, finished, occupancy };
  }, [state.students, config.seatingCapacity]);

  return (
    <div className="min-h-screen bg-[#F5F5F0] text-[#141414] font-sans selection:bg-[#5A5A40] selection:text-white">
      {/* Header */}
      <header className="border-b border-[#141414]/10 bg-white/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#5A5A40] rounded-xl flex items-center justify-center text-white shadow-lg shadow-[#5A5A40]/20">
              <TrendingUp size={20} />
            </div>
            <div>
              <h1 className="font-bold text-lg tracking-tight">BJTU Dining Sim</h1>
              <p className="text-[10px] uppercase tracking-widest opacity-50 font-semibold">Simulation System v1.0</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {state.isRunning && (
              <div className="flex items-center gap-2 bg-[#E4E3E0] px-4 py-2 rounded-full border border-[#141414]/5">
                <Clock size={16} className="text-[#5A5A40]" />
                <span className="font-mono text-sm font-bold">T: {state.currentTime} / {config.simulationDuration}</span>
              </div>
            )}
            <button 
              onClick={() => setShowConfig(!showConfig)}
              className="p-2 hover:bg-[#E4E3E0] rounded-full transition-colors"
            >
              <Settings size={20} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Visualization & Controls */}
          <div className="lg:col-span-8 space-y-8">
            
            {/* Control Bar */}
            <div className="bg-white rounded-3xl p-4 shadow-sm border border-[#141414]/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {!state.isRunning ? (
                  <button 
                    onClick={startSimulation}
                    className="flex items-center gap-2 bg-[#5A5A40] text-white px-6 py-2.5 rounded-2xl font-bold hover:bg-[#4A4A30] transition-all active:scale-95 shadow-lg shadow-[#5A5A40]/20"
                  >
                    <Play size={18} fill="currentColor" />
                    Start Simulation
                  </button>
                ) : (
                  <>
                    <button 
                      onClick={togglePause}
                      className="flex items-center gap-2 bg-[#E4E3E0] px-6 py-2.5 rounded-2xl font-bold hover:bg-[#D4D3D0] transition-all active:scale-95"
                    >
                      {state.isPaused ? <Play size={18} fill="currentColor" /> : <Pause size={18} fill="currentColor" />}
                      {state.isPaused ? 'Resume' : 'Pause'}
                    </button>
                    <button 
                      onClick={resetSimulation}
                      className="p-2.5 hover:bg-[#E4E3E0] rounded-2xl transition-all text-[#141414]/60"
                    >
                      <RotateCcw size={20} />
                    </button>
                  </>
                )}
              </div>

              <div className="flex items-center gap-6 pr-4">
                <div className="text-right">
                  <p className="text-[10px] uppercase font-bold opacity-40">Status</p>
                  <p className="text-sm font-bold flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${state.isRunning ? (state.isPaused ? 'bg-yellow-500' : 'bg-green-500 animate-pulse') : 'bg-red-500'}`} />
                    {state.isRunning ? (state.isPaused ? 'Paused' : 'Running') : 'Idle'}
                  </p>
                </div>
              </div>
            </div>

            {/* Canteen Visualization */}
            <div className="bg-white rounded-[40px] p-8 shadow-sm border border-[#141414]/5 min-h-[500px] relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[#5A5A40]/20 to-transparent" />
              
              <div className="space-y-12">
                {/* Windows Section */}
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-serif italic text-xl">Service Windows</h3>
                    <span className="text-xs font-mono opacity-40">{state.windows.length} Active</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {state.windows.map((window, idx) => (
                      <div key={window.id} className="bg-[#F5F5F0] rounded-2xl p-4 border border-[#141414]/5 relative group">
                        <div className="flex items-center justify-between mb-3">
                          <span className="text-[10px] font-bold opacity-30">W-{idx + 1}</span>
                          <span className="text-xs font-bold text-[#5A5A40]">{window.queue.length}</span>
                        </div>
                        <div className="h-24 flex flex-col-reverse gap-1 overflow-hidden">
                          <AnimatePresence>
                            {window.queue.slice(0, 8).map((student, sIdx) => (
                              <motion.div 
                                key={student.id}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, scale: 0.5 }}
                                className="h-2 w-full bg-[#5A5A40] rounded-full opacity-60"
                                style={{ opacity: 1 - (sIdx * 0.1) }}
                              />
                            ))}
                          </AnimatePresence>
                          {window.queue.length > 8 && (
                            <div className="text-[8px] text-center font-bold opacity-30">+{window.queue.length - 8} more</div>
                          )}
                        </div>
                        <div className="mt-3 pt-3 border-t border-[#141414]/5 flex justify-between items-center">
                          <span className="text-[9px] uppercase font-bold opacity-30">Served</span>
                          <span className="text-xs font-mono font-bold">{window.totalServed}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Dining Area Section */}
                <div>
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="font-serif italic text-xl">Dining Hall</h3>
                    <span className="text-xs font-mono opacity-40">{stats.occupancy.toFixed(1)}% Occupancy</span>
                  </div>
                  <div className="grid grid-cols-10 gap-2">
                    {state.tables.map((table) => (
                      <div 
                        key={table.id}
                        className={`aspect-square rounded-lg transition-all duration-500 border ${
                          table.isOccupied 
                            ? 'bg-[#5A5A40] border-[#5A5A40] shadow-sm' 
                            : 'bg-white border-[#141414]/5'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Stats & Config */}
          <div className="lg:col-span-4 space-y-8">
            
            {/* Real-time Stats */}
            <div className="bg-[#141414] text-white rounded-[40px] p-8 shadow-xl">
              <h3 className="text-sm font-bold uppercase tracking-widest opacity-50 mb-8">Live Metrics</h3>
              
              <div className="space-y-8">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                      <Users size={20} />
                    </div>
                    <div>
                      <p className="text-xs opacity-50 font-bold uppercase">Queuing</p>
                      <p className="text-2xl font-serif italic">{stats.queuing}</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="opacity-20" />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                      <LayoutGrid size={20} />
                    </div>
                    <div>
                      <p className="text-xs opacity-50 font-bold uppercase">Dining</p>
                      <p className="text-2xl font-serif italic">{stats.dining}</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="opacity-20" />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center">
                      <TrendingUp size={20} />
                    </div>
                    <div>
                      <p className="text-xs opacity-50 font-bold uppercase">Total Served</p>
                      <p className="text-2xl font-serif italic">{stats.finished}</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="opacity-20" />
                </div>

                <div className="pt-8 border-t border-white/10">
                  <div className="flex justify-between items-end mb-2">
                    <p className="text-xs opacity-50 font-bold uppercase">Capacity Usage</p>
                    <p className="text-xl font-mono font-bold">{stats.occupancy.toFixed(0)}%</p>
                  </div>
                  <div className="h-2 w-full bg-white/10 rounded-full overflow-hidden">
                    <motion.div 
                      className="h-full bg-white"
                      initial={{ width: 0 }}
                      animate={{ width: `${stats.occupancy}%` }}
                      transition={{ type: 'spring', damping: 20 }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Configuration Panel */}
            <AnimatePresence>
              {showConfig && (
                <motion.div 
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 20 }}
                  className="bg-white rounded-[40px] p-8 shadow-sm border border-[#141414]/5"
                >
                  <div className="flex items-center gap-2 mb-8">
                    <Settings size={18} className="text-[#5A5A40]" />
                    <h3 className="font-bold text-lg">Simulation Config</h3>
                  </div>

                  <div className="space-y-6">
                    <div className="space-y-2">
                      <label className="text-[10px] uppercase font-bold opacity-40">Window Count</label>
                      <input 
                        type="range" min="1" max="12" step="1"
                        value={config.windowCount}
                        onChange={(e) => setConfig({...config, windowCount: parseInt(e.target.value)})}
                        className="w-full accent-[#5A5A40]"
                      />
                      <div className="flex justify-between text-xs font-mono font-bold">
                        <span>1</span>
                        <span className="text-[#5A5A40]">{config.windowCount}</span>
                        <span>12</span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] uppercase font-bold opacity-40">Seating Capacity</label>
                      <input 
                        type="range" min="10" max="200" step="10"
                        value={config.seatingCapacity}
                        onChange={(e) => setConfig({...config, seatingCapacity: parseInt(e.target.value)})}
                        className="w-full accent-[#5A5A40]"
                      />
                      <div className="flex justify-between text-xs font-mono font-bold">
                        <span>10</span>
                        <span className="text-[#5A5A40]">{config.seatingCapacity}</span>
                        <span>200</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-[10px] uppercase font-bold opacity-40">Avg Serving (min)</label>
                        <input 
                          type="number"
                          value={config.avgServingTime}
                          onChange={(e) => setConfig({...config, avgServingTime: parseInt(e.target.value)})}
                          className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm font-bold focus:ring-2 focus:ring-[#5A5A40]"
                        />
                      </div>
                      <div className="space-y-2">
                        <label className="text-[10px] uppercase font-bold opacity-40">Avg Dining (min)</label>
                        <input 
                          type="number"
                          value={config.avgDiningTime}
                          onChange={(e) => setConfig({...config, avgDiningTime: parseInt(e.target.value)})}
                          className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm font-bold focus:ring-2 focus:ring-[#5A5A40]"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] uppercase font-bold opacity-40">Arrival Rate (std/min)</label>
                      <input 
                        type="number"
                        value={config.arrivalRate}
                        onChange={(e) => setConfig({...config, arrivalRate: parseInt(e.target.value)})}
                        className="w-full bg-[#F5F5F0] border-none rounded-xl px-4 py-2 text-sm font-bold focus:ring-2 focus:ring-[#5A5A40]"
                      />
                    </div>
                  </div>

                  <div className="mt-8 p-4 bg-[#F5F5F0] rounded-2xl flex gap-3">
                    <Info size={16} className="text-[#5A5A40] shrink-0 mt-0.5" />
                    <p className="text-[10px] leading-relaxed opacity-60">
                      Adjust parameters to observe how canteen flow changes. High arrival rates with low window counts will lead to long queues.
                    </p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="max-w-7xl mx-auto px-6 py-12 border-t border-[#141414]/5 mt-12">
        <div className="flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2 opacity-40">
            <TrendingUp size={16} />
            <span className="text-xs font-bold uppercase tracking-widest">BJTU Dining Simulation Project</span>
          </div>
          <p className="text-[10px] font-bold opacity-30 uppercase tracking-widest">
            Software Comprehensive Training Course Group
          </p>
        </div>
      </footer>
    </div>
  );
}
