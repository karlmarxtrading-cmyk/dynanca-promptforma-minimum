<?php

use Illuminate\Support\Facades\Route;

Route::get('/', fn () => redirect('/workspace', 302));
Route::view('/workspace', 'app');
Route::view('/workspace/heavy', 'app');
