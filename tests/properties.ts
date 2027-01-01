// Property tests for the core rules: instead of a few hand-picked cases, fast-check plays thousands of random
// games and checks that the things that must always be true stay true. When one fails it prints the smallest
// input that breaks it and a seed to replay it.
//
// They are in tests/properties/, a file for each part of the game, and this runs them all. One file runs by itself too:
// npx tsx tests/properties/gathering.ts. A new core rule should come with the property it must keep (see
// docs/architecture/testing.md).
import './properties/world';
import './properties/days';
import './properties/ground';
import './properties/villagers';
import './properties/dodge';
import './properties/spells';
import './properties/runes';
import './properties/gathering';
import './properties/requests';
import './properties/goods';
import './properties/tower';
import './properties/defense';
import './properties/story';
import './properties/land';
