import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';
import { PhysicsComponent } from './components/physics/physics.component';
import { MathematicsComponent } from './components/mathematics/mathematics.component';
import { NotFoundComponent } from './components/not-found/not-found.component';
import { SimulationComponent } from './components/simulation/simulation.component';
import { WelcomeComponent } from './welcome/welcome.component';

const routes: Routes = [
  { path: 'welcome', component: WelcomeComponent },
  { path: 'simulation', component: SimulationComponent },
  { path: 'mathematics', component: MathematicsComponent },
  { path: 'physics', component: PhysicsComponent },
  { path: '', redirectTo: '/welcome', pathMatch: 'full' },
  { path: '**', component: NotFoundComponent }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
