import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import mongoose, { Connection } from 'mongoose';

// Sessions follow the async call chain, so services need no session argument.
mongoose.set('transactionAsyncLocalStorage', true);

/**
 * Runs work in a transaction on a replica set (Atlas, for example). A standalone
 * mongod has no transactions, so there the same steps run in order and rely on
 * conditional updates and unique indexes, which protect both setups.
 */
@Injectable()
export class TxService implements OnApplicationBootstrap {
  private supported = false;
  constructor(@InjectConnection() private connection: Connection) {}

  async onApplicationBootstrap() {
    const hello = await this.connection.db!.admin().command({ hello: 1 });
    this.supported = !!hello.setName || hello.msg === 'isdbgrid';
    if (!this.supported) new Logger('Transactions').log('Standalone MongoDB detected: using atomic conditional updates without transactions');
  }

  async run<T>(work: () => Promise<T>): Promise<T> {
    if (!this.supported) return work();
    return (await this.connection.transaction(work)) as T;
  }
}
