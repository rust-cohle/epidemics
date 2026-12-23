import { Component } from '@angular/core';
import { SocketService } from './services/io/socket/socket.service';

@Component({
  standalone: false,
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent {
  constructor(private socketService: SocketService) {
    this.socketService.init();
  }
}
