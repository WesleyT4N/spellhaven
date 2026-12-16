import { areaOf } from '../../../src/game/areas';
const a = areaOf('town');
console.log(JSON.stringify({ start: a.start, cols: a.cols, rows: a.rows, solids: a.props.filter(p => p.solid).map(p => [p.x, p.y, p.solid!.halfW, p.solid!.up, p.solid!.down]) }));
