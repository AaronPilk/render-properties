import test from 'node:test'
import assert from 'node:assert/strict'
import { buildInventory, extractLegacyRoutes, extractRebuildPublicPaths } from './legacy-route-inventory.mjs'

const rebuild = `const publicPages = new Set(['/about', '/buy-property']); if (url.pathname === '/') {}`

test('captures literal GET and GET matches with prefixes without inventing destinations', () => {
  const legacy = `<?php
// Route::get('/commented', 'Controller@index');
Route::get('/', 'Home@index');
Route::get('/about', 'About@index');
Route::match(['POST', 'GET'], '/buy-property', 'Home@index');
Route::match(['PUT', 'PATCH'], '/ignored', 'Home@index');
Route::group(['prefix' => 'control', 'middleware' => ['auth']], function () {
 Route::get('/', 'Admin@index');
 Route::get('/user/{id}', 'Admin@show');
});
Route::get('/blog/{slug}', 'Blog@show');
Auth::routes();`
  const result = buildInventory(legacy, rebuild)
  assert.deepEqual(result.legacyRoutes.map((route) => route.pathTemplate), ['/', '/about', '/buy-property', '/control/', '/control/user/{id}', '/blog/{slug}'])
  assert.equal(result.legacyRoutes[1].comparison, 'same-literal-path-in-rebuild-review-content')
  assert.equal(result.legacyRoutes[3].scope, 'auth-group')
  assert.equal(result.legacyRoutes[4].comparison, 'manual-review-no-destination-proposed')
  assert.match(result.warnings[0], /Auth::routes/)
  assert.doesNotMatch(JSON.stringify(result), /destinationUrl|redirectTo/)
})

test('ignores comments and route-like text in strings and respects nested groups', () => {
  const result = extractLegacyRoutes(`<?php
/* Route::get('/fake', 'x'); */
$fake = "Route::get('/also-fake', 'x');";
Route::group(['prefix' => 'one'], function () {
 Route::group(['prefix' => 'two', 'middleware' => ['auth']], function () {
  Route::get('/things/{id}', 'A@index');
 });
});`)
  assert.deepEqual(result.routes.map(({ pathTemplate, scope }) => ({ pathTemplate, scope })), [{ pathTemplate: '/one/two/things/{id}', scope: 'auth-group' }])
})

test('fails closed if rebuild public list changes from literals', () => {
  assert.throws(() => extractRebuildPublicPaths(`const publicPages = new Set(otherPages); if (url.pathname === '/') {}`))
  assert.throws(() => extractRebuildPublicPaths(`const publicPages = new Set(['/about', ...otherPages]); if (url.pathname === '/') {}`))
})

test('refuses same-path comparison if a group cannot be resolved', () => {
  const result = buildInventory(`Route::group($opts); Route::get('/about', 'X');`, rebuild)
  assert.equal(result.legacyRoutes[0].comparison, 'manual-review-no-destination-proposed')
})
