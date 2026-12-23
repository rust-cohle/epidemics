import { NgModule } from '@angular/core';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { MatSliderModule } from '@angular/material/slider';
import { MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';

@NgModule({
  exports: [
    MatProgressBarModule,
    MatRadioModule,
    MatSliderModule,
    MatSnackBarModule,
    MatTabsModule,
  ]
})
export class MaterialModule { }
