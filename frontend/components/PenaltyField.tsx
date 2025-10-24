"use client";

import { useEffect, useState, useRef } from "react";

interface PenaltyFieldProps {
  shots: number[];
  currentShotIndex: number;
  isAnimating?: boolean;
  onAnimationComplete?: () => void;
  goaliePosition?: number;
  results?: boolean[]; // true = goal, false = saved
}

export default function PenaltyField({ 
  shots, 
  currentShotIndex,
  isAnimating = false, 
  onAnimationComplete,
  goaliePosition = 1,
  results = []
}: PenaltyFieldProps) {
  const [animating, setAnimating] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (isAnimating) {
      setAnimating(true);
      
      // Animation lasts 1 second (ball stops moving)
      timeoutRef.current = setTimeout(() => {
        setAnimating(false);
        onAnimationComplete?.();
      }, 1000);

      return () => {
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
      };
    } else {
      setAnimating(false);
    }
  }, [isAnimating, onAnimationComplete]);

  const getDirectionLabel = (dir: number) => {
    switch (dir) {
      case 0: return "Left";
      case 1: return "Middle";
      case 2: return "Right";
      default: return "";
    }
  };

  const getBallPosition = (dir: number) => {
    switch (dir) {
      case 0: return { x: -80, y: -120 }; // Left
      case 1: return { x: 0, y: -140 }; // Middle
      case 2: return { x: 80, y: -120 }; // Right
      default: return { x: 0, y: -140 };
    }
  };

  const getGoaliePositionX = (position: number) => {
    switch (position) {
      case 0: return -60; // Left
      case 1: return 0;   // Middle
      case 2: return 60;  // Right
      default: return 0;
    }
  };

  const currentShot = shots[currentShotIndex];
  const isGoal = currentShot !== undefined && currentShot !== goaliePosition;

  return (
    <div className="relative w-full h-96 flex items-center justify-center">
      {/* Soccer Field */}
      <div className="absolute inset-0 bg-gradient-to-b from-green-600 to-green-700 rounded-lg overflow-hidden">
        {/* Field lines */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-32 h-1 bg-white/30"></div>
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-40 h-20 border-2 border-white/30 rounded-t-full"></div>
      </div>

      {/* Goal */}
      <div className="absolute top-8 left-1/2 -translate-x-1/2 w-64 h-32 z-10">
        {/* Goal net */}
        <div className={`absolute inset-0 border-4 border-white rounded-t-lg ${animating ? 'animate-[goalShake_0.5s_ease-in-out]' : ''}`}>
          {/* Net pattern */}
          <div className="absolute inset-0 opacity-50">
            {[...Array(8)].map((_, i) => (
              <div key={`v-${i}`} className="absolute top-0 bottom-0 w-px bg-white/40" style={{ left: `${(i + 1) * 12.5}%` }}></div>
            ))}
            {[...Array(6)].map((_, i) => (
              <div key={`h-${i}`} className="absolute left-0 right-0 h-px bg-white/40" style={{ top: `${(i + 1) * 16.66}%` }}></div>
            ))}
          </div>
        </div>

        {/* Goal posts */}
        <div className="absolute -left-1 top-0 bottom-0 w-2 bg-white rounded-full"></div>
        <div className="absolute -right-1 top-0 bottom-0 w-2 bg-white rounded-full"></div>
        <div className="absolute -top-1 left-0 right-0 h-2 bg-white rounded-full"></div>
      </div>

      {/* Goalkeeper */}
      <div 
        className={`absolute top-24 left-1/2 -translate-x-1/2 z-20 transition-transform duration-500`}
        style={{
          transform: animating
            ? `translateX(${getGoaliePositionX(goaliePosition)}px) translateX(-50%)`
            : 'translateX(-50%)'
        }}
      >
        <div className="relative">
          {/* Goalie body */}
          <div className="w-8 h-12 bg-orange-500 rounded-t-full flex items-center justify-center">
            <div className="w-4 h-4 bg-orange-600 rounded-full"></div>
          </div>
          {/* Goalie head */}
          <div className="absolute -top-3 left-1/2 -translate-x-1/2 w-6 h-6 bg-yellow-700 rounded-full"></div>
          {/* Goalie arms */}
          <div className="absolute top-2 -left-3 w-3 h-8 bg-orange-500 rounded-full -rotate-45"></div>
          <div className="absolute top-2 -right-3 w-3 h-8 bg-orange-500 rounded-full rotate-45"></div>
        </div>
      </div>

      {/* Soccer Ball */}
      <div 
        key={`ball-${currentShotIndex}-${animating}`}
        className={`absolute bottom-20 left-1/2 -translate-x-1/2 z-30`}
        style={{
          animation: animating && currentShot !== undefined
            ? 'ballKick 1s ease-out forwards'
            : 'none',
          '--ball-x': animating && currentShot !== undefined ? `${getBallPosition(currentShot).x}px` : '0px',
          '--ball-y': animating && currentShot !== undefined ? `${getBallPosition(currentShot).y}px` : '0px'
        } as React.CSSProperties}
      >
        <div className="relative">
          <div className="w-10 h-10 bg-white rounded-full shadow-lg flex items-center justify-center">
            {/* Ball pattern */}
            <div className="w-3 h-3 border-2 border-black rounded-full"></div>
            <div className="absolute top-1 left-2 w-2 h-2 border border-black rounded-full"></div>
            <div className="absolute bottom-1 right-2 w-2 h-2 border border-black rounded-full"></div>
          </div>
        </div>
      </div>

      {/* Shot indicators and result */}
      {shots.length > 0 && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-40">
          <div className="flex gap-2 mb-2">
            {shots.map((shot, idx) => (
              <div 
                key={idx} 
                className={`px-3 py-1 rounded-full text-xs font-bold transition-all duration-300 ${
                  idx === currentShotIndex && animating 
                    ? 'bg-yellow-400 text-black scale-110' 
                    : results[idx] === true
                      ? 'bg-green-500 text-white'
                      : results[idx] === false
                        ? 'bg-red-500 text-white'
                        : 'bg-white/80 text-gray-700'
                }`}
              >
                {results[idx] === true ? '⚽ Goal' : results[idx] === false ? '🚫 Saved' : getDirectionLabel(shot)}
              </div>
            ))}
          </div>
          {animating && currentShot !== undefined && (
            <div className={`text-center text-2xl font-bold animate-bounce ${isGoal ? 'text-green-400' : 'text-red-400'}`}>
              {isGoal ? '⚽ GOAL!' : '🚫 SAVED!'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

