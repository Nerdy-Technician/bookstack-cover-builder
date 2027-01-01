@if($cbldEntity && userCan($cbldEntity->getMorphClass() . '-update', $cbldEntity))
    @php
        $cbldCover = cbld_cover_url($cbldEntity);
        $cbldUrl = url('/covers/' . $cbldEntity->getMorphClass() . '/' . $cbldEntity->id);
    @endphp
    <div class="mb-xl cbld-block">
        <h5>Cover</h5>
        <a href="{{ $cbldUrl }}" class="cbld-block-thumb" style="--cbld-h: {{ cbld_hue($cbldEntity) }}">
            @if($cbldCover)<img src="{{ $cbldCover }}" alt="Current cover">@else<span>No cover yet</span>@endif
        </a>
        <div class="icon-list text-link">
            <a href="{{ $cbldUrl }}" class="icon-list-item"><span>@icon('image')</span><span>{{ $cbldCover ? 'Redesign cover' : 'Design a cover' }}</span></a>
            <a href="{{ url('/covers') }}" class="icon-list-item"><span>@icon('images')</span><span>All covers</span></a>
        </div>
    </div>
    <style>
        .cbld-block-thumb { display: block; margin-bottom: .6rem; border-radius: 6px; overflow: hidden; aspect-ratio: 2 / 1;
            background: linear-gradient(135deg, hsl(var(--cbld-h) 55% 46%), hsl(calc(var(--cbld-h) + 40) 60% 30%)); }
        .cbld-block-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
        .cbld-block-thumb span { display: flex; height: 100%; align-items: center; justify-content: center; color: rgba(255,255,255,.85); font-size: .8rem; }
    </style>
@endif
