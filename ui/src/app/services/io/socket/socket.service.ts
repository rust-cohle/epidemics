import { Inject, Injectable } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { IEpidemicsSnapshot, ISpaceTimeRecord, WorldConfig } from '@epidemics/engine';
import { Observable } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { ReplayRunnerStartConfig } from '../../runner/runner.interface';
import { ResourceCreated } from '../rest/rest.service';
import { SocketConfig, SOCKET_CONFIG } from './socket.token';

export enum ComputationEvent {
  Start = "Start",
  Progressing = "Progressing",
  Complete = "Complete",
  NotStarted = "NotStarted",
  Failed = "Failed"
}

export interface IComputationProgress {
  frames?: {
    computed: number;
    remaining: number;
    total: number;
  };
  progression?: {
    percent: number;
    etaInMs: number;
  };
  epidemics?: IEpidemicsSnapshot[];
}

export interface IComputationRequestEvent {
  computing: boolean;
  reason: string;
}

export interface IComputationProgressEvent<T> {
  type: ComputationEvent;
  payload?: T;
  progress?: IComputationProgress;
}

@Injectable({
  providedIn: 'root'
})
export class SocketService {
  private socket: Socket;

  constructor(@Inject(SOCKET_CONFIG) private socketCfg: SocketConfig, private matSnackBar: MatSnackBar) {
    this.socket = io(socketCfg.url, socketCfg.options);
  }

  init(): void {
    this.socket.connect();
    this.socket.on("connect", () => console.log("connected"));

    this.socket.on("computationRequestEvent", (event: IComputationRequestEvent) => {
      // Only surface refusals. The "computation started" confirmation is noise:
      // the UI already shows computing progress inline.
      if (event.computing) {
        return;
      }
      this.matSnackBar.open(`Computation not started: ${event.reason}`, "Close", {
        duration: 10000
      });
    });
  }

  computationProgress$(): Observable<IComputationProgressEvent<ISpaceTimeRecord | ResourceCreated>> {
    return new Observable((observer) => {
      const handler = (event: unknown) => {
        let parsedEvent = event;
        if (typeof event === "string") {
          try {
            parsedEvent = JSON.parse(event);
          } catch (err) {
            console.error("Failed to parse a 'computationProgressEvent' message:", err);
            return;
          }
        }

        observer.next(parsedEvent as IComputationProgressEvent<ISpaceTimeRecord | ResourceCreated>);
      };

      this.socket.on("computationProgressEvent", handler);

      // Teardown: remove the listener when unsubscribed
      return () => {
        this.socket.off("computationProgressEvent", handler);
      };
    });
  }

  requestComputation(config: ReplayRunnerStartConfig, worldConfig: WorldConfig): void {
    this.socket.emit("computationRequest", { ...config, ...worldConfig });
  }
}
