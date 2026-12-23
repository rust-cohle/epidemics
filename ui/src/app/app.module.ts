import { HttpClientModule } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';

import { environment } from '../environments/environment';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { CannonBallComponent } from './components/physics/cannon-ball/cannon-ball.component';
import { CollisionOneDComponent } from './components/physics/collision-one-d/collision-one-d.component';
import { PhysicsComponent } from './components/physics/physics.component';
import { MathematicsComponent } from './components/mathematics/mathematics.component';
import { NotFoundComponent } from './components/not-found/not-found.component';
import { NumberFieldComponent } from './components/number-field/number-field.component';
import { PageTitleComponent } from './components/page-title/page-title.component';
import { SimulationComponent } from './components/simulation/simulation.component';
import { TexDirective } from './directives/tex.directive';
import { MaterialModule } from './modules/material.module';
import { SOCKET_CONFIG } from './services/io/socket/socket.token';
import { WelcomeComponent } from './welcome/welcome.component';

@NgModule({
  declarations: [
    AppComponent,
    WelcomeComponent,
    SimulationComponent,
    NotFoundComponent,
    PageTitleComponent,
    MathematicsComponent,
    TexDirective,
    PhysicsComponent,
    CannonBallComponent,
    CollisionOneDComponent,
    NumberFieldComponent,
  ],
  imports: [
    BrowserModule,
    FormsModule,
    ReactiveFormsModule,
    AppRoutingModule,
    BrowserAnimationsModule,
    MaterialModule,
    HttpClientModule
  ],
  exports: [
    FormsModule,
    ReactiveFormsModule,
    PageTitleComponent
  ],
  providers: [
    {
      provide: SOCKET_CONFIG,
      useValue: {
        url: environment.production ? `${window.location.origin}:3333` : `http://localhost:3333`,
        options: {
          withCredentials: true
        }
      }
    }
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }
