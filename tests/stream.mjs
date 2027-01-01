// Made-up streamed answers of the Claude API, for the tests that ask it something.
/** A streamed answer. end: why it stopped; null leaves the stream hanging in the air, as a lost connection does. */
export const sse = (parts, { end = 'end_turn', usage = {}, more = {} } = {}) => {
  const e = (type, d) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`,
    first = { input_tokens: 1000, cache_creation_input_tokens: 50000, cache_read_input_tokens: 0, output_tokens: 1, ...usage };
  return (
    e('message_start', {
      message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: first },
    }) +
    e('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }) +
    parts.map(text => e('content_block_delta', { index: 0, delta: { type: 'text_delta', text } })).join('') +
    (end
      ? e('content_block_stop', { index: 0 }) +
        e('message_delta', { delta: { stop_reason: end, ...more }, usage: { output_tokens: 2000 } }) +
        e('message_stop', {})
      : e('error', { error: { type: 'overloaded_error', message: 'Overloaded' } }))
  );
};
/** A streamed turn that asks for tools. calls: [[name, input], ...]. say: what it writes before that. */
export const wants = (calls, { say = '', usage = {} } = {}) => {
  const e = (type, d) => `event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`,
    first = { input_tokens: 1000, cache_creation_input_tokens: 50000, cache_read_input_tokens: 0, output_tokens: 1, ...usage },
    blocks = [
      { start: { type: 'thinking', thinking: '', signature: '' }, delta: { type: 'signature_delta', signature: 'signed' } },
      say && { start: { type: 'text', text: '' }, delta: { type: 'text_delta', text: say } },
      ...calls.map(([name, input], i) => ({
        start: { type: 'tool_use', id: `t${i}-${name}`, name, input: {} },
        delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) },
      })),
    ].filter(Boolean);
  return (
    e('message_start', {
      message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: first },
    }) +
    blocks
      .map(
        (b, index) =>
          e('content_block_start', { index, content_block: b.start }) +
          e('content_block_delta', { index, delta: b.delta }) +
          e('content_block_stop', { index }),
      )
      .join('') +
    e('message_delta', { delta: { stop_reason: 'tool_use' }, usage: { output_tokens: 200 } }) +
    e('message_stop', {})
  );
};
export const stream = body => ({ status: 200, contentType: 'text/event-stream', body });
