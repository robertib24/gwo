function [x, f, trace] = gwo(cost, lb, ub, nAgents, iters)
%GWO  Grey Wolf Optimizer (Mirjalili et al., 2014), minimization. Same rules as optim/gwo.py.
%   cost takes an nAgents-by-dim matrix and returns nAgents values. trace holds the cost of
%   every evaluation, in the order they were made. Call rng(seed) first to repeat a run.

    lb = lb(:)';
    ub = ub(:)';
    dim = numel(lb);
    X = lb + (ub - lb) .* rand(nAgents, dim);
    fx = cost(X);
    trace = fx(:);
    [leadF, order] = sort(fx(:));
    leadF = leadF(1:3);
    leadX = X(order(1:3), :);  % alpha, beta, delta

    for t = 0:iters-2
        a = 2 * (1 - t / iters);
        total = zeros(nAgents, dim);
        for p = 1:3
            A = a * (2 * rand(nAgents, dim) - 1);
            C = 2 * rand(nAgents, dim);
            total = total + leadX(p, :) - A .* abs(C .* leadX(p, :) - X);
        end
        X = min(max(total / 3, lb), ub);
        fx = cost(X);
        trace = [trace; fx(:)]; %#ok<AGROW>

        % wolves are checked one by one, and a new alpha does not push the old one down to beta
        for k = 1:nAgents
            if fx(k) < leadF(1)
                leadF(1) = fx(k);
                leadX(1, :) = X(k, :);
            end
            if fx(k) > leadF(1) && fx(k) < leadF(2)
                leadF(2) = fx(k);
                leadX(2, :) = X(k, :);
            end
            if fx(k) > leadF(1) && fx(k) > leadF(2) && fx(k) < leadF(3)
                leadF(3) = fx(k);
                leadX(3, :) = X(k, :);
            end
        end
    end

    x = leadX(1, :);
    f = leadF(1);
end
