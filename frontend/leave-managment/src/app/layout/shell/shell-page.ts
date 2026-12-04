import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-shell-page',
  templateUrl: './shell-page.html',
  styleUrl: './shell-page.css',
})
export class ShellPage {
  private readonly route = inject(ActivatedRoute);

  protected readonly title = this.route.snapshot.title ?? 'Workspace';
  protected readonly description = this.getDescription();

  private getDescription(): string {
    const description = this.route.snapshot.data['description'];
    return typeof description === 'string'
      ? description
      : 'Your leave management workspace.';
  }
}
