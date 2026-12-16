import { Component, Input } from '@angular/core';
const paths = {
  user: 'M20 21a8 8 0 0 0-16 0 M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  guests: 'M15 20a6 6 0 0 0-12 0M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M16 4q6 3 0 7M17 14q5 1 5 6',
  date: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  arrow: 'M3 12h18m-7-7 7 7-7 7',
  filter: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z',
  menu: 'M2 6h20M2 12h20M2 18h20',
  close: 'M5 5l14 14M19 5 5 19',
};
@Component({
  selector: 'bh-icon',
  template:
    '<svg width="21" height="21" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.6"><path [attr.d]="paths[name]"/></svg>',
})
export class Icon {
  readonly paths = paths;
  @Input() name: keyof typeof paths = 'arrow';
}
