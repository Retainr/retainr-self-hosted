const field = id => document.getElementById(id);
const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD'});

function updateEstimate() {
  const membership = field('offer').value === 'monthly';
  field('baseline').textContent = membership
    ? 'Compare against the tools you would already own, including any one-time extension. Count only additional time the membership saves.'
    : 'Use your usual reporting process as the baseline.';
  const inputs = ['before','after','reports','rate'].map(field);
  const result = field('result');
  if (inputs.some(input => !Number.isFinite(input.valueAsNumber) || !input.validity.valid)) {
    result.textContent = 'Enter valid figures in all four fields.';
    return;
  }
  const [before, after, reports, rate] = inputs.map(input => input.valueAsNumber);
  const minutes = (before - after) * reports;
  const value = minutes * rate / 60;
  if (!Number.isFinite(minutes) || !Number.isFinite(value)) {
    result.textContent = 'These figures are too large to calculate.';
    return;
  }
  const time = Math.abs(minutes).toLocaleString('en-US', {maximumFractionDigits:2});
  const lines = [minutes < 0 ? time+' extra minutes per month.' : time+' minutes saved per month.',
    'Monthly time value: '+dollars.format(value)+'.'];
  if (membership) lines.push('After the proposed monthly fee: '+dollars.format(value - 59)+' per month.');
  else if (value > 0) lines.push('Time value covers the one-time price after '+Math.ceil(49 / value * reports)+' comparable report(s).');
  else lines.push('The measured time saving does not cover the one-time price.');
  result.textContent = lines.join('\n');
}
for (const id of ['before','after','reports','rate']) field(id).addEventListener('input',updateEstimate);
field('offer').addEventListener('change',() => {
  // A different offer requires its own baseline and reviewed timing.
  field('before').value = '';
  field('after').value = '';
  updateEstimate();
});
