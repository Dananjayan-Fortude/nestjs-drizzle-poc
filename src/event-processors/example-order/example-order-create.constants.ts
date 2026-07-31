/**
 * Shared identifiers for the `example-order.create` event flow. Producer
 * (controller) and consumer reference these so the two sides cannot drift.
 *
 * Topic naming convention: `<cloud>.<platform>.<source>.<domain>.<action>.<version>`
 *   <cloud>    = `aws`
 *   <platform> = `rapid`
 *   <source>   = `appevents` (JSON events from services; CDC topics use `eventsource`)
 *   <domain>   = `example-order` (rename when forking the template)
 *   <action>   = `create`
 *   <version>  = `1` (bump when the event payload shape breaks compatibility)
 */
export const EXAMPLE_ORDER_CREATE_TOPIC =
  'aws.rapid.appevents.example-order.create.1';

/** Stable identifier so subscription survives partition rebalances. */
export const EXAMPLE_ORDER_CREATE_GROUP_ID =
  'rapid-example-service.example-order-create-consumer';

/** Set on the `x-event-type` Kafka header for downstream filtering. */
export const EXAMPLE_ORDER_CREATE_EVENT_TYPE = 'example-order.create';
