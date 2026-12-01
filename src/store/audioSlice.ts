import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// 1. Define the Voice Note data structure
export interface VoiceNote { 
    id: string; 
    title: string; 
    uri: string; 
    createdAt: string; 
    duration: number; // Duration in seconds 
    }

//2. Define the initial state type and value
 interface AudioState { notes: VoiceNote[]; 
    }