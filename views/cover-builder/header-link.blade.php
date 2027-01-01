@if(!user()->isGuest() && (userCan('book-update-all') || userCan('bookshelf-update-all') || userCan('book-update-own') || userCan('bookshelf-update-own')))
    <a href="{{ url('/covers') }}" @if(request()->is('covers*')) class="active" @endif>@icon('image')Covers</a>
@endif
