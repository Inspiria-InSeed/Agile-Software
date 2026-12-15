/**
 * FILE GUIDE
 * Small service that provides the root greeting. A service holds application logic
 * independently of the HTTP layer.
 */

import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {

  getHello(): string {
    return 'Hello World!';
  }
}
