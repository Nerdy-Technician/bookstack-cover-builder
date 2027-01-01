@extends('layouts.simple')

@section('body')
<div class="container">
    <div class="card content-wrap auto-height">
        <h1 class="list-heading">Covers</h1>
        <p class="text-muted mb-none">Design covers for the books and shelves you can edit.</p>
    </div>

    @foreach(['bookshelf' => 'Shelves', 'book' => 'Books'] as $type => $label)
        @if(!empty($rows[$type]))
            @php
                $missing = count(array_filter($rows[$type], function ($r) { return !$r['cover']; }));
                $summary = count($rows[$type]) . ($missing ? ', ' . $missing . ' without a cover' : '');
            @endphp
            <div class="card content-wrap auto-height">
                <h2 class="list-heading">{{ $label }} <span class="text-muted text-small">{{ $summary }}</span></h2>
                <div class="cbld-grid">
                    @foreach($rows[$type] as $r)
                        <a href="{{ url('/covers/' . $type . '/' . $r['id']) }}" class="cbld-item" style="--cbld-h: {{ $r['hue'] }}">
                            <span class="cbld-item-img{{ $r['cover'] ? '' : ' cbld-item-empty' }}">
                                @if($r['cover'])<img src="{{ $r['cover'] }}" alt="" loading="lazy">@else<span>No cover</span>@endif
                            </span>
                            <span class="cbld-item-name">{{ $r['name'] }}</span>
                            <span class="cbld-item-cta text-small">{{ $r['cover'] ? 'Redesign' : 'Design cover' }}</span>
                        </a>
                    @endforeach
                </div>
            </div>
        @endif
    @endforeach
</div>
<style>
    .cbld-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 1rem; }
    .cbld-item { display: flex; flex-direction: column; gap: .35rem; color: inherit; text-decoration: none; }
    .cbld-item-img { display: block; aspect-ratio: 2 / 1; border-radius: 6px; overflow: hidden; border: 1px solid rgba(127,127,127,.2); }
    .cbld-item-img img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cbld-item-empty { display: flex; align-items: center; justify-content: center; color: rgba(255,255,255,.85); font-size: .8rem;
        background: linear-gradient(135deg, hsl(var(--cbld-h) 55% 46%), hsl(calc(var(--cbld-h) + 40) 60% 30%)); }
    .cbld-item-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cbld-item-cta { color: var(--color-primary); }
    .cbld-item:hover .cbld-item-img { border-color: var(--color-primary); }
</style>
@stop
