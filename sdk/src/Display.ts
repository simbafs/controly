/**
 * @file Implements the Display client for the Controly SDK.
 */

import { Client } from './Client.js'
import {
	OutgoingMessage,
	StatusPayload,
	CommandHandler,
	CommandPayload,
	DisplayEventMap,
	SubscribedPayload,
	UnsubscribedPayload,
	ClientOptions,
} from './types.js'

/**
 * The Display client for Controly.
 * This class is used for devices that need to be controlled remotely.
 * It connects to the server, registers its commands, and listens for incoming command messages.
 *
 * @example
 * ```javascript
 * const display = new controly.Display({
 *   serverUrl: 'ws://localhost:8080/ws',
 *   id: 'my-unique-display-01',
 *   commandUrl: 'https://example.com/commands.json',
 *   token: 'your-secret-token', // Optional
 * });
 *
 * display.command('play_pause', (args, fromControllerId) => {
 *   console.log(`Received 'play_pause' from ${fromControllerId}`);
 *   // ... implement logic
 *   display.updateStatus({ playback: 'playing' });
 * });
 *
 * display.on('open', (id) => {
 *   console.log(`Display connected with ID: ${id}`);
 * });
 *
 * display.connect();
 * ```
 */
export class Display extends Client<DisplayEventMap> {
	private commandHandlers: Map<string, CommandHandler<any>> = new Map()
	private _subscriberCount: number = 0

	/**
	 * Creates an instance of a Display client.
	 * @param options The configuration options for the Display.
	 */
	constructor(options: ClientOptions) {
		super(options, {
			type: 'display',
			id: options.id || '',
			token: options.token || '',
		})
	}

	/**
	 * Registers a handler function for a specific command.
	 * When a Controller sends a command with a matching name, this handler is executed.
	 *
	 * @template T - The expected type of the arguments for this command.
	 * @param commandName The name of the command to handle (e.g., 'play_pause').
	 * @param callback The function to execute when the command is received.
	 * It receives the command arguments and the ID of the originating Controller.
	 */
	public command<T extends Record<string, any> = Record<string, any>>(
		commandName: string,
		callback: CommandHandler<T>,
	): void {
		this.commandHandlers.set(commandName, callback)
	}

	/**
	 * Sends a status update to all subscribed Controllers.
	 * This should be called whenever the state of the Display changes.
	 *
	 * @param payload An object representing the current status of the Display.
	 * This can be any object that is serializable to JSON.
	 * @throws {Error} if the WebSocket is not connected.
	 */
	public updateStatus(payload: StatusPayload): void {
		this.sendMessage({
			type: 'status',
			payload,
		})
	}

	public setCommandList(commandList: string) {
		this.sendMessage({
			type: 'set_command',
			payload: commandList,
		})
	}

	/**
	 * Returns the current number of controllers subscribed to this Display.
	 * @returns The number of subscribed controllers.
	 */
	public subscribers(): number {
		return this._subscriberCount
	}

	/**
	 * Processes incoming messages from the server, specific to the Display client.
	 * @param message The parsed message from the server.
	 * @internal
	 */
	protected processMessage(message: OutgoingMessage<any, any>): void {
		if (message.type === 'command' && message.from) {
			const command = message.payload as CommandPayload
			const handler = this.commandHandlers.get(command.name)
			if (handler) {
				try {
					handler(command.args || {}, message.from)
				} catch (error) {
					console.error(`Error executing handler for command "${command.name}":`, error)
				}
			} else {
				// It's not mandatory to handle all commands, so we just log a warning.
				console.warn(`Received unhandled command: "${command.name}"`)
			}
		} else if (message.type === 'subscribed') {
			const payload = message.payload as SubscribedPayload
			this._subscriberCount = payload.count
			this.emitter.emit('subscribed', payload, message.from)
		} else if (message.type === 'unsubscribed') {
			const payload = message.payload as UnsubscribedPayload
			this._subscriberCount = payload.count
			this.emitter.emit('unsubscribed', payload, message.from)
		}
	}
}
